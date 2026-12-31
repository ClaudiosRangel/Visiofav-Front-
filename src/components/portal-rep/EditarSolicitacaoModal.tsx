'use client'
/**
 * O representante altera a própria solicitação enquanto o orçamento ainda não foi precificado.
 * Só os campos alterados são enviados; o Comercial é avisado no setor Orçamento e no Pedido/Proposta.
 */
import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Group, Modal, Stack, Switch, Text, TextInput, Textarea } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import EntregasFracionadas, { LINHA_VAZIA, entregasValidas, type EntregaLinha, type ModoProgramacao } from './EntregasFracionadas'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sol = Record<string, any>

const CAMPOS_TEXTO: Array<{ chave: string; rotulo: string; area?: boolean; dica?: string }> = [
  { chave: 'produtoNome', rotulo: 'Produto' },
  { chave: 'tipoEmbalagem', rotulo: 'Tipo de embalagem' },
  { chave: 'quantidade', rotulo: 'Quantidade' },
  { chave: 'numeroCompraCliente', rotulo: 'Nº de compra do cliente' },
  { chave: 'tiragensTexto', rotulo: 'Tiragens', dica: 'Ex.: 10000, 15000, 25000' },
  { chave: 'medidasTexto', rotulo: 'Medidas (C x L x A)' },
  { chave: 'cartao', rotulo: 'Cartão' },
  { chave: 'gramaturaTexto', rotulo: 'Gramatura' },
  { chave: 'variacoesArte', rotulo: 'Cores / variações de arte' },
  { chave: 'acabamentos', rotulo: 'Acabamentos', area: true },
  { chave: 'acondicionamento', rotulo: 'Acondicionamento' },
  { chave: 'quantidadePorVolume', rotulo: 'Quantidade por volume' },
]

const CAMPOS_AREA: Array<{ chave: string; rotulo: string }> = [
  { chave: 'alteracaoImpressao', rotulo: 'Alteração na impressão' },
  { chave: 'explicacaoArte', rotulo: 'Explicação da arte' },
  { chave: 'discriminacao', rotulo: 'Discriminação' },
  { chave: 'observacoes', rotulo: 'Observações' },
]

function inicial(sol: Sol): Record<string, string> {
  const v: Record<string, string> = {}
  for (const c of [...CAMPOS_TEXTO, ...CAMPOS_AREA]) v[c.chave] = sol[c.chave] == null ? '' : String(sol[c.chave])
  v.dataEntrega = sol.dataEntrega ? String(sol.dataEntrega).slice(0, 10) : ''
  v.entregaEndereco = sol.entregaEndereco ?? ''
  return v
}

export default function EditarSolicitacaoModal({
  solicitacao, aberto, onFechar,
}: { solicitacao: Sol; aberto: boolean; onFechar: () => void }) {
  const celular = useMediaQuery('(max-width: 48em)')
  const qc = useQueryClient()
  const base = useMemo(() => inicial(solicitacao), [solicitacao])
  const baseMesmoEnd = solicitacao.entregaMesmoEndereco !== false
  const [v, setV] = useState<Record<string, string>>(base)
  const [mesmoEnd, setMesmoEnd] = useState(baseMesmoEnd)
  const [erro, setErro] = useState<string | null>(null)
  const fracionada = String(solicitacao.tipoEntrega || '').toUpperCase() === 'FRACIONADA'
  // Na repetição o produto não muda: só impressão, quantidade e entrega.
  const repeticao = String(solicitacao.tipoPedido || '').toUpperCase() === 'REPETICAO'
  const camposVisiveis = repeticao ? CAMPOS_TEXTO.filter((c) => ['quantidade', 'numeroCompraCliente', 'tiragensTexto', 'variacoesArte'].includes(c.chave)) : CAMPOS_TEXTO
  const listaBase = (Array.isArray(solicitacao.entregasProgramadas) ? solicitacao.entregasProgramadas : []) as Array<{ data: string; quantidade: number; porMes?: boolean; variacao?: unknown }>
  /** Programação por variação (grade da família): só o Comercial altera, para não perder as variações. */
  const porVariacao = listaBase.some((e) => !!e.variacao)
  const modoBase: ModoProgramacao = listaBase.length && listaBase.every((e) => e.porMes) ? 'MES' : 'DATA'
  const entregasBase = useMemo<EntregaLinha[]>(
    () => (listaBase.length
      ? listaBase.map((e) => ({ data: String(e.data).slice(0, modoBase === 'MES' ? 7 : 10), quantidade: Number(e.quantidade) }))
      : [{ ...LINHA_VAZIA }]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [solicitacao],
  )
  const [entregas, setEntregas] = useState<EntregaLinha[]>(entregasBase)
  const [modoEntrega, setModoEntrega] = useState<ModoProgramacao>(modoBase)

  useEffect(() => { if (aberto) { setV(base); setMesmoEnd(baseMesmoEnd); setEntregas(entregasBase); setErro(null) } }, [aberto, base, baseMesmoEnd, entregasBase])

  const salvar = useMutation({
    mutationFn: async (corpo: Record<string, unknown>) => {
      const { data } = await portalRepApi.patch(`/solicitacoes-orcamento/${solicitacao.id}`, corpo)
      return data as { alterados: number; pendente?: boolean }
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['portal-rep-solicitacoes-orcamento'] })
      notifications.show({
        message: r.pendente
          ? 'Alteração enviada. O orçamento já está em andamento, então o Comercial precisa aceitar. Você será avisado da resposta.'
          : r.alterados ? 'Alterações salvas. O Comercial foi avisado.' : 'Nada foi alterado.',
        color: r.pendente ? 'orange' : r.alterados ? 'green' : 'gray',
        autoClose: r.pendente ? 9000 : 5000,
      })
      qc.invalidateQueries({ queryKey: ['portal-rep-alteracoes'] })
      onFechar()
    },
    onError: (e: unknown) => {
      const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message
      setErro(m || 'Não foi possível salvar. Tente novamente.')
    },
  })

  function set(k: string, val: string) { setV((a) => ({ ...a, [k]: val })) }

  function enviar() {
    setErro(null)
    const corpo: Record<string, unknown> = {}
    for (const k of Object.keys(base)) {
      if (v[k] === base[k]) continue
      if (k === 'quantidade') {
        const n = Number(v[k].replace(/\./g, '').replace(',', '.'))
        if (!Number.isFinite(n) || n <= 0) { setErro('Informe uma quantidade válida.'); return }
        corpo[k] = n
      } else if (k === 'tipoEmbalagem') {
        if (!v[k].trim()) { setErro('Informe o tipo de embalagem.'); return }
        corpo[k] = v[k].trim()
      } else {
        corpo[k] = v[k].trim() === '' ? null : v[k].trim()
      }
    }
    if (fracionada && !porVariacao) {
      const novas = entregasValidas(entregas, modoEntrega)
      const antigas = entregasValidas(entregasBase, modoBase)
      if (novas.length === 0) { setErro('Informe ao menos uma data e quantidade de entrega.'); return }
      if (JSON.stringify(novas) !== JSON.stringify(antigas)) corpo.entregasProgramadas = novas
      delete corpo.dataEntrega
    }
    if (mesmoEnd !== baseMesmoEnd) corpo.entregaMesmoEndereco = mesmoEnd
    if (!mesmoEnd && v.entregaEndereco !== base.entregaEndereco) corpo.entregaEndereco = v.entregaEndereco.trim() || null
    if (!mesmoEnd && !(v.entregaEndereco || '').trim()) { setErro('Informe o endereço de entrega.'); return }
    if (Object.keys(corpo).length === 0) { onFechar(); return }
    salvar.mutate(corpo)
  }

  return (
    <Modal opened={aberto} onClose={onFechar} title="Alterar orçamento" size="lg" fullScreen={!!celular} centered>
      <Stack gap="sm">
        <Alert color="blue" variant="light" p="xs">
          <Text size="xs">
            Altere só o que mudou. Se o orçamento ainda não começou, a mudança vale na hora. Se já começou, o Comercial precisa aceitar e você é avisado da resposta.
          </Text>
        </Alert>
        {repeticao && (
          <Alert color="yellow" variant="light" p="xs">
            <Text size="xs">Pedido de repetição: material, medidas e acabamentos ficam como no pedido original. Só impressão, quantidade e entrega podem mudar.</Text>
          </Alert>
        )}
        {camposVisiveis.map((c) =>
          c.area ? (
            <Textarea key={c.chave} label={c.rotulo} autosize minRows={2} value={v[c.chave]} onChange={(e) => set(c.chave, e.currentTarget.value)} />
          ) : (
            <TextInput key={c.chave} label={c.rotulo} description={c.dica} value={v[c.chave]}
              inputMode={c.chave === 'quantidade' ? 'numeric' : undefined}
              onChange={(e) => set(c.chave, e.currentTarget.value)} />
          ),
        )}
        {fracionada && porVariacao ? (
          <Alert color="gray" variant="light" p="xs">
            <Text size="xs">A entrega deste pedido está programada por variação. Para mudar, fale com o Comercial pela conversa do orçamento.</Text>
          </Alert>
        ) : fracionada ? (
          <EntregasFracionadas value={entregas} onChange={setEntregas} quantidadeTotal={Number(solicitacao.quantidade) || null}
            modo={modoEntrega} onModoChange={setModoEntrega} />
        ) : (
          <TextInput label="Data de entrega desejada" type="date" value={v.dataEntrega} onChange={(e) => set('dataEntrega', e.currentTarget.value)} />
        )}
        <Switch label="Entregar no mesmo endereço do cliente" checked={mesmoEnd} onChange={(e) => setMesmoEnd(e.currentTarget.checked)} />
        {!mesmoEnd && (
          <Textarea label="Endereço de entrega" autosize minRows={2} value={v.entregaEndereco} onChange={(e) => set('entregaEndereco', e.currentTarget.value)} />
        )}
        {CAMPOS_AREA.map((c) => (
          <Textarea key={c.chave} label={c.rotulo} autosize minRows={2} maxLength={4000} value={v[c.chave]} onChange={(e) => set(c.chave, e.currentTarget.value)} />
        ))}
        {erro && <Alert color="red" p="xs">{erro}</Alert>}
        <Group justify="flex-end" gap="sm" mt="xs">
          <Button variant="default" onClick={onFechar}>Cancelar</Button>
          <Button loading={salvar.isPending} onClick={enviar}>Salvar alterações</Button>
        </Group>
      </Stack>
    </Modal>
  )
}
