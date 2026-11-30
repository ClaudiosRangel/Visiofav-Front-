'use client'

/**
 * Enquadramento tributário da empresa + Reforma Tributária (IBS/CBS).
 * Carrega e grava em /fiscal/reforma-tributaria/configuracao (independente do "Salvar" da empresa).
 * O enquadramento define o CRT dos documentos fiscais (1 Simples, 2 Simples com excesso, 3 Regime normal, 4 MEI)
 * e se o IBS/CBS é destacado em cada ano.
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Group, NumberInput, Paper, Select, Stack, Switch, Table, Text, TextInput } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

type Enquadramento = 'MEI' | 'SIMPLES' | 'SIMPLES_EXCESSO' | 'PRESUMIDO' | 'REAL'
interface Aliquotas { cbs?: number; ibsUf?: number; ibsMun?: number }
interface Config {
  enquadramento: Enquadramento
  crt: number
  simplesRegular: boolean
  informarEm2026: boolean
  cteCst: string
  cteCClassTrib: string
  nfeCst: string
  nfeCClassTrib: string
  baseExcluiIcms: boolean
  baseExcluiPisCofins: boolean
  pisCofinsPerc: number
  aliquotas: Record<string, Aliquotas>
  cBenefPorCst: Record<string, string>
  orcAplicar: boolean
  orcAno: number | null
  orcRemoverPisCofins: boolean
  orcCreditoMateriais: boolean
  orcIcmsPerc: number
  aliquotasPadrao: Record<string, Required<Aliquotas>>
  enquadramentos: Array<{ value: Enquadramento; label: string; crt: number }>
}

const ANOS = ['2026', '2027', '2028', '2029', '2030', '2031', '2032']
const CSTS_CBENEF = ['00', '10', '20', '30', '40', '41', '50', '51', '60', '70', '90']
const ehSimples = (e: Enquadramento) => e === 'MEI' || e === 'SIMPLES' || e === 'SIMPLES_EXCESSO'

export function ReformaTributariaSecao() {
  const [cfg, setCfg] = useState<Config | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<Config>('/fiscal/reforma-tributaria/configuracao')
      .then((r) => setCfg(r.data))
      .catch((e) => setErro(e?.response?.data?.message || 'Não foi possível carregar a configuração tributária'))
  }, [])

  if (erro) return <Alert color="red">{erro}</Alert>
  if (!cfg) return <Text size="sm" c="dimmed">Carregando configuração tributária…</Text>

  const set = (p: Partial<Config>) => setCfg((c) => (c ? { ...c, ...p } : c))
  const setAliq = (ano: string, campo: keyof Aliquotas, v: number | string) =>
    setCfg((c) => {
      if (!c) return c
      const atual = { ...(c.aliquotas[ano] ?? {}) }
      if (typeof v === 'number') atual[campo] = v
      else delete atual[campo]
      return { ...c, aliquotas: { ...c.aliquotas, [ano]: atual } }
    })

  const salvar = async () => {
    setSalvando(true)
    try {
      const { data } = await api.put<Config>('/fiscal/reforma-tributaria/configuracao', {
        enquadramento: cfg.enquadramento,
        simplesRegular: cfg.simplesRegular,
        informarEm2026: cfg.informarEm2026,
        cteCst: cfg.cteCst,
        cteCClassTrib: cfg.cteCClassTrib,
        nfeCst: cfg.nfeCst,
        nfeCClassTrib: cfg.nfeCClassTrib,
        baseExcluiIcms: cfg.baseExcluiIcms,
        baseExcluiPisCofins: cfg.baseExcluiPisCofins,
        pisCofinsPerc: cfg.pisCofinsPerc,
        aliquotas: cfg.aliquotas,
        cBenefPorCst: cfg.cBenefPorCst,
        orcAplicar: cfg.orcAplicar,
        orcAno: cfg.orcAno,
        orcRemoverPisCofins: cfg.orcRemoverPisCofins,
        orcCreditoMateriais: cfg.orcCreditoMateriais,
        orcIcmsPerc: cfg.orcIcmsPerc,
      })
      setCfg(data)
      notifications.show({ title: 'Configuração tributária salva', message: `CRT dos documentos: ${data.crt}`, color: 'green' })
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao salvar', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  const simples = ehSimples(cfg.enquadramento)

  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="md">
        <Text fw={600}>Enquadramento e Reforma Tributária (IBS/CBS)</Text>

        <Group grow align="flex-start">
          <Select
            label="Enquadramento tributário"
            description={`CRT nos documentos fiscais: ${cfg.enquadramentos.find((e) => e.value === cfg.enquadramento)?.crt ?? '—'}`}
            data={cfg.enquadramentos.map((e) => ({ value: e.value, label: e.label }))}
            value={cfg.enquadramento}
            allowDeselect={false}
            onChange={(v) => v && set({ enquadramento: v as Enquadramento })}
          />
          <Switch
            mt="lg"
            label="Informar IBS/CBS em 2026 (ano de teste)"
            description="Destaque informativo (CBS 0,9% e IBS 0,1%, sem cobrança). Ligue depois de testar um CT-e em homologação."
            checked={cfg.informarEm2026}
            onChange={(e) => set({ informarEm2026: e.currentTarget.checked })}
          />
        </Group>

        {simples && cfg.enquadramento !== 'SIMPLES_EXCESSO' && (
          <Switch
            label="A partir de 2027, recolher IBS/CBS por fora do Simples (regime regular)"
            description="Desligado: o IBS/CBS vai no DAS e não é destacado na nota. Ligado: destaca e gera crédito ao cliente."
            checked={cfg.simplesRegular}
            onChange={(e) => set({ simplesRegular: e.currentTarget.checked })}
          />
        )}

        <Group grow align="flex-start">
          <TextInput label="CST IBS/CBS — frete (CT-e)" value={cfg.cteCst} maxLength={3} onChange={(e) => set({ cteCst: e.currentTarget.value })} />
          <TextInput label="Classificação tributária — frete (CT-e)" value={cfg.cteCClassTrib} maxLength={6} onChange={(e) => set({ cteCClassTrib: e.currentTarget.value })} />
          <TextInput label="CST IBS/CBS — venda (NF-e)" value={cfg.nfeCst} maxLength={3} onChange={(e) => set({ nfeCst: e.currentTarget.value })} />
          <TextInput label="Classificação tributária — venda (NF-e)" value={cfg.nfeCClassTrib} maxLength={6} onChange={(e) => set({ nfeCClassTrib: e.currentTarget.value })} />
        </Group>

        <Group grow align="flex-start">
          <Switch label="Base do IBS/CBS sem o ICMS" checked={cfg.baseExcluiIcms} onChange={(e) => set({ baseExcluiIcms: e.currentTarget.checked })} />
          <Switch label="Base sem PIS/Cofins (até 2026)" checked={cfg.baseExcluiPisCofins} onChange={(e) => set({ baseExcluiPisCofins: e.currentTarget.checked })} />
          <NumberInput
            label="PIS + Cofins do regime (%)"
            value={cfg.pisCofinsPerc}
            min={0}
            max={100}
            decimalScale={2}
            decimalSeparator=","
            disabled={!cfg.baseExcluiPisCofins}
            onChange={(v) => set({ pisCofinsPerc: typeof v === 'number' ? v : 0 })}
          />
        </Group>

        <div>
          <Text size="sm" fw={600} mb={4}>Alíquotas por ano (%)</Text>
          <Text size="xs" c="dimmed" mb="xs">
            Em branco = padrão da lei. A CBS de 2027 (11,2%) depende da alíquota de referência fixada pelo Senado; de 2029 em diante
            informe as alíquotas publicadas.
          </Text>
          <Table withTableBorder verticalSpacing={4}>
            <Table.Thead>
              <Table.Tr><Table.Th>Ano</Table.Th><Table.Th>CBS</Table.Th><Table.Th>IBS estadual</Table.Th><Table.Th>IBS municipal</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {ANOS.map((ano) => {
                const p = cfg.aliquotasPadrao[ano]
                const a = cfg.aliquotas[ano] ?? {}
                return (
                  <Table.Tr key={ano}>
                    <Table.Td>{ano}</Table.Td>
                    {(['cbs', 'ibsUf', 'ibsMun'] as const).map((k) => (
                      <Table.Td key={k}>
                        <NumberInput
                          size="xs"
                          w={110}
                          min={0}
                          max={100}
                          decimalScale={4}
                          decimalSeparator=","
                          placeholder={p ? String(p[k]).replace('.', ',') : 'informar'}
                          value={a[k] ?? ''}
                          onChange={(v) => setAliq(ano, k, v)}
                        />
                      </Table.Td>
                    ))}
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        </div>

        <div>
          <Text size="sm" fw={600} mb={4}>Código de benefício fiscal (cBenef) por CST de ICMS</Text>
          <Text size="xs" c="dimmed" mb="xs">
            Exigido por algumas UFs em cada item da NF-e (ex.: RJ). Deixe em branco o CST que não leva código.
          </Text>
          <Group gap="sm">
            {CSTS_CBENEF.map((cst) => (
              <TextInput
                key={cst}
                size="xs"
                w={130}
                label={`CST ${cst}`}
                placeholder="ex.: RJ822377"
                maxLength={10}
                value={cfg.cBenefPorCst?.[cst] ?? ''}
                onChange={(e) => {
                  const v = e.currentTarget.value.toUpperCase()
                  setCfg((c) => (c ? { ...c, cBenefPorCst: { ...(c.cBenefPorCst ?? {}), [cst]: v } } : c))
                }}
              />
            ))}
          </Group>
        </div>

        <Paper withBorder p="sm" bg="var(--mantine-color-default)">
          <Stack gap="xs">
            <Switch
              label="Aplicar a Reforma Tributária no orçamento gráfico"
              description="Ligado: o IBS/CBS do ano escolhido entra no custo e no valor de todos os orçamentos em aberto. Em 2026 o valor só aparece como informação."
              checked={cfg.orcAplicar}
              onChange={(e) => set({ orcAplicar: e.currentTarget.checked })}
            />
            {cfg.orcAplicar && (
              <Group grow align="flex-start">
                <Select
                  label="Ano de referência do orçamento"
                  data={[{ value: '', label: 'Ano corrente' }, ...ANOS.map((a) => ({ value: a, label: a }))]}
                  value={cfg.orcAno ? String(cfg.orcAno) : ''}
                  allowDeselect={false}
                  onChange={(v) => set({ orcAno: v ? Number(v) : null })}
                />
                <Switch
                  mt="lg"
                  label="Tirar PIS/Cofins do custo de venda (2027+)"
                  checked={cfg.orcRemoverPisCofins}
                  onChange={(e) => set({ orcRemoverPisCofins: e.currentTarget.checked })}
                />
                <Switch
                  mt="lg"
                  label="Abater o crédito de IBS/CBS dos materiais"
                  checked={cfg.orcCreditoMateriais}
                  onChange={(e) => set({ orcCreditoMateriais: e.currentTarget.checked })}
                />
                <NumberInput
                  label="ICMS fora da base (%)"
                  description="Só vale com 'Base do IBS/CBS sem o ICMS'"
                  value={cfg.orcIcmsPerc}
                  min={0}
                  max={100}
                  decimalScale={2}
                  decimalSeparator=","
                  disabled={!cfg.baseExcluiIcms}
                  onChange={(v) => set({ orcIcmsPerc: typeof v === 'number' ? v : 0 })}
                />
              </Group>
            )}
          </Stack>
        </Paper>

        <Alert variant="light" icon={<IconInfoCircle size={16} />}>
          O CT-e já sai com o grupo IBS/CBS conforme esta configuração. Confirme com a contabilidade o CST e a classificação tributária
          de cada operação.
        </Alert>

        <Group justify="flex-end">
          <Button onClick={() => void salvar()} loading={salvando}>Salvar configuração tributária</Button>
        </Group>
      </Stack>
    </Paper>
  )
}
