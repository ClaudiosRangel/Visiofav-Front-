"""
TEST SUITE 52 — Módulo Gerencial (visão executiva)
==================================================
Spec .kiro/specs/gerencial-executivo (repo do back). Valida por API:

- estrutura de cada tela (executiva, comercial, rentabilidade, produção × orçado,
  produção, financeiro, alertas) com o schema esperado;
- permissões por tela (admin vê todas) e cadastro de metas (grava e lê de volta);
- PDF com logo responde application/pdf;
- isolamento multi-tenant: a meta de QA gravada numa empresa não aparece na outra.

O login de QA é SUPER_ADMIN: o moduloGuard dá bypass, então todas as telas respondem.
"""
import pytest

from wms_api import WmsApiClient

PERIODO = {"inicio": "2026-01-01", "fim": "2026-12-31"}
PERIODO_META_QA = "2099-12"


def _get(wms_api: WmsApiClient, path: str, params=None):
    resp = wms_api._get(path, params)
    assert resp.status == 200, f"GET {path} -> {resp.status}: {resp.text()}"
    return resp.json()


class TestEstruturaTelas:
    def test_permissoes_minhas(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/permissoes/minhas")
        assert corpo["admin"] is True
        for tela in ("executiva", "comercial", "rentabilidade", "producao-orcado", "producao", "financeiro", "alertas", "metas"):
            assert tela in corpo["telas"]

    def test_executiva(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/executiva", PERIODO)
        chaves = {i["chave"] for i in corpo["indicadores"]}
        assert {"faturamento", "margem", "conversao", "entrega", "inadimplencia", "atrasadas"} <= chaves
        for i in corpo["indicadores"]:
            assert i["semaforo"] in ("verde", "ambar", "vermelho", "neutro")
        f = corpo["funil"]
        assert 0 <= f["conversaoQtdPerc"] <= 100
        assert f["aprovados"] + f["recusados"] + f["vencidos"] <= f["enviados"] <= f["criados"]
        assert isinstance(corpo["serieFaturamento"], list) and len(corpo["serieFaturamento"]) == 365

    def test_comercial(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/comercial", PERIODO)
        assert "motivosRecusa" in corpo and isinstance(corpo["motivosRecusa"], list)
        assert set(corpo["rankings"].keys()) == {"vendedor", "cliente", "linha", "produto"}
        total_pct = sum(m["percentual"] for m in corpo["motivosRecusa"])
        if corpo["motivosRecusa"]:
            assert abs(total_pct - 100) < 1

    def test_rentabilidade(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/rentabilidade", PERIODO)
        assert "resumo" in corpo and "calculos" in corpo
        for c in corpo["calculos"][:20]:
            assert c["situacao"] in ("APROVADO", "RECUSADO", "VENCIDO")
            assert abs(c["lucroBruto"] - (c["valor"] - c["custo"])) < 0.02

    def test_producao_orcado(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/producao-orcado", PERIODO)
        assert "linhas" in corpo and "resumo" in corpo and corpo["aviso"]

    def test_producao(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/producao", PERIODO)
        for chave in ("resumoPorProcesso", "serieDiaria", "paretoParadas", "entrega", "opsAtrasadas", "cargaPorMaquina"):
            assert chave in corpo

    def test_financeiro(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/financeiro", PERIODO)
        assert len(corpo["fluxoSemanal"]) == 8
        assert [f["faixa"] for f in corpo["inadimplenciaPorFaixa"]] == ["0-30", "31-60", "61-90", "90+"]

    def test_alertas(self, wms_api: WmsApiClient):
        corpo = _get(wms_api, "/gerencial/alertas", PERIODO)
        ordem = {"alta": 0, "media": 1, "baixa": 2}
        grav = [ordem[a["gravidade"]] for a in corpo["alertas"]]
        assert grav == sorted(grav)

    def test_pdf_executiva(self, wms_api: WmsApiClient):
        resp = wms_api._get("/gerencial/pdf/executiva", PERIODO)
        assert resp.status == 200
        assert "application/pdf" in resp.headers.get("content-type", "")
        assert resp.body()[:4] == b"%PDF"


class TestMetas:
    def test_grava_e_le_meta(self, wms_api: WmsApiClient):
        resp = wms_api._request.put(
            wms_api._url(f"/gerencial/metas/{PERIODO_META_QA}"),
            headers=wms_api._headers(com_json=True),
            data={"metaFaturamento": 123456.78, "margemMinimaPerc": 18, "conversaoAlvoPerc": 40, "entregaNoPrazoPerc": 95, "limiteDesvioPerc": 10},
        )
        assert resp.status == 200, resp.text()
        corpo = _get(wms_api, "/gerencial/metas", {"ano": 2099})
        meta = next(m for m in corpo["metas"] if m["periodo"] == PERIODO_META_QA)
        assert meta["metaFaturamento"] == pytest.approx(123456.78)
        assert meta["margemMinimaPerc"] == pytest.approx(18)

    def test_meta_invalida_400(self, wms_api: WmsApiClient):
        resp = wms_api._request.put(
            wms_api._url("/gerencial/metas/2099-13"),
            headers=wms_api._headers(com_json=True),
            data={"metaFaturamento": 1},
        )
        assert resp.status == 400

    def test_isolamento_meta(self, wms_api: WmsApiClient):
        token, outra = wms_api.token_de_outra_empresa()
        if not token:
            pytest.skip("Usuário de QA só tem uma empresa")
        resp = wms_api.get_com_token("/gerencial/metas", token, {"ano": 2099})
        assert resp.status == 200
        periodos = [m["periodo"] for m in resp.json()["metas"]]
        valores = [m["metaFaturamento"] for m in resp.json()["metas"] if m["periodo"] == PERIODO_META_QA]
        assert 123456.78 not in valores, f"Meta de QA vazou para a empresa {outra}: {periodos}"
