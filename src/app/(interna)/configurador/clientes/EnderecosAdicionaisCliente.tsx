'use client'

/**
 * Endereços de ENTREGA (vários, um padrão) ou de COBRANÇA do cliente.
 * Vazio = usa o endereço principal. CEP preenche o endereço e o código IBGE.
 */
import { ActionIcon, Badge, Button, Group, Paper, Radio, Select, Stack, Text, TextInput, Tooltip } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { MunicipioAutocomplete } from '@/components/fiscal/MunicipioAutocomplete'

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']

export interface EnderecoAdicional {
  chave: number
  tipo: 'ENTREGA' | 'COBRANCA'
  descricao?: string | null
  cnpj?: string | null
  inscEstadual?: string | null
  contato?: string | null
  telefone?: string | null
  logradouro?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  codigoMunicipio?: string | null
  uf?: string | null
  cep?: string | null
  padrao?: boolean
}

let seq = 0
const limpar = ({ chave: _c, ...e }: EnderecoAdicional) => e

/** Carrega/grava todos os endereços do cliente; cada aba mostra só o seu tipo. */
export function useEnderecosCliente(clienteId: string | undefined) {
  const [lista, setLista] = useState<EnderecoAdicional[]>([])
  const [alterado, setAlterado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    if (!clienteId) { setLista([]); return }
    api.get(`/clientes/${clienteId}/enderecos`)
      .then(({ data }) => { setLista((data as any[]).map((e) => ({ ...e, chave: ++seq }))); setAlterado(false) })
      .catch(() => setLista([]))
  }, [clienteId])
  async function salvar() {
    if (!clienteId) return
    setSalvando(true)
    try {
      const { data } = await api.put(`/clientes/${clienteId}/enderecos`, { enderecos: lista.map(limpar) })
      setLista((data as any[]).map((e) => ({ ...e, chave: ++seq })))
      setAlterado(false)
    } finally {
      setSalvando(false)
    }
  }
  return { lista, setLista: (fn: (l: EnderecoAdicional[]) => EnderecoAdicional[]) => { setLista(fn); setAlterado(true) }, alterado, salvando, salvar }
}

export function EnderecosAdicionaisCliente({ tipo, estado }: { tipo: 'ENTREGA' | 'COBRANCA'; estado: ReturnType<typeof useEnderecosCliente> }) {
  const doTipo = estado.lista.filter((e) => e.tipo === tipo)
  const mudar = (chave: number, campo: Partial<EnderecoAdicional>) => estado.setLista((l) => l.map((e) => (e.chave === chave ? { ...e, ...campo } : e)))

  async function buscarCep(chave: number, cep: string) {
    const d = (cep || '').replace(/\D/g, '')
    if (d.length !== 8) return
    try {
      const e = await (await fetch(`https://viacep.com.br/ws/${d}/json/`)).json()
      if (e?.erro) return
      mudar(chave, { logradouro: e.logradouro || undefined, bairro: e.bairro || undefined, cidade: e.localidade, uf: e.uf, codigoMunicipio: e.ibge ? String(e.ibge) : undefined })
    } catch {
      /* sem internet: preenche à mão */
    }
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {tipo === 'ENTREGA'
            ? 'Locais de entrega. Sem endereço aqui, a entrega é no endereço principal. O marcado como padrão vem sugerido no pedido.'
            : 'Endereço de cobrança. Sem endereço aqui, a cobrança vai para o endereço principal.'}
        </Text>
        <Group gap="xs">
          {(tipo === 'ENTREGA' || doTipo.length === 0) && (
            <Button size="xs" variant="light" leftSection={<IconPlus size={14} />}
              onClick={() => estado.setLista((l) => [...l, { chave: ++seq, tipo, padrao: doTipo.length === 0 }])}>
              Incluir endereço
            </Button>
          )}
        </Group>
      </Group>
      {doTipo.length === 0 && <Text size="sm" c="dimmed" ta="center" py="md">Usa o endereço principal.</Text>}
      {doTipo.map((e) => (
        <Paper key={e.chave} withBorder p="sm" radius="md">
          <Group justify="space-between" mb={6}>
            <Group gap="xs">
              {tipo === 'ENTREGA' && (
                <Radio size="xs" label="Padrão" checked={!!e.padrao}
                  onChange={() => estado.setLista((l) => l.map((x) => (x.tipo === tipo ? { ...x, padrao: x.chave === e.chave } : x)))} />
              )}
              {e.padrao && tipo === 'ENTREGA' && <Badge size="xs" variant="light">sugerido no pedido</Badge>}
            </Group>
            <Tooltip label="Remover endereço">
              <ActionIcon size="sm" variant="subtle" color="red" onClick={() => estado.setLista((l) => l.filter((x) => x.chave !== e.chave))}>
                <IconTrash size={14} />
              </ActionIcon>
            </Tooltip>
          </Group>
          <div className="grid grid-cols-12 gap-2">
            <TextInput size="xs" className="col-span-4" label="Descrição" placeholder="ex.: Depósito Barueri" value={e.descricao ?? ''} onChange={(ev) => mudar(e.chave, { descricao: ev.currentTarget.value })} />
            <TextInput size="xs" className="col-span-3" label="CNPJ" placeholder="se for outro estabelecimento" value={e.cnpj ?? ''} onChange={(ev) => mudar(e.chave, { cnpj: ev.currentTarget.value })} />
            <TextInput size="xs" className="col-span-2" label="Inscrição Estadual" value={e.inscEstadual ?? ''} onChange={(ev) => mudar(e.chave, { inscEstadual: ev.currentTarget.value })} />
            <TextInput size="xs" className="col-span-3" label="CEP" placeholder="preenche o endereço" value={e.cep ?? ''}
              onChange={(ev) => { const v = ev.currentTarget.value; mudar(e.chave, { cep: v }); if (v.replace(/\D/g, '').length === 8) void buscarCep(e.chave, v) }} />
            <TextInput size="xs" className="col-span-6" label="Logradouro" value={e.logradouro ?? ''} onChange={(ev) => mudar(e.chave, { logradouro: ev.currentTarget.value })} />
            <TextInput size="xs" className="col-span-2" label="Número" value={e.numero ?? ''} onChange={(ev) => mudar(e.chave, { numero: ev.currentTarget.value })} />
            <TextInput size="xs" className="col-span-4" label="Complemento" value={e.complemento ?? ''} onChange={(ev) => mudar(e.chave, { complemento: ev.currentTarget.value })} />
            <TextInput size="xs" className="col-span-3" label="Bairro" value={e.bairro ?? ''} onChange={(ev) => mudar(e.chave, { bairro: ev.currentTarget.value })} />
            <Select size="xs" className="col-span-2" label="UF" data={UFS} searchable value={e.uf || null}
              onChange={(v) => mudar(e.chave, { uf: v || '', ...(v !== e.uf ? { codigoMunicipio: '' } : {}) })} />
            <div className="col-span-4">
              <MunicipioAutocomplete label="Cidade" uf={e.uf || ''} value={e.cidade || ''} onChange={(v) => mudar(e.chave, { cidade: v })}
                onSelect={(m) => mudar(e.chave, { cidade: m.nome, codigoMunicipio: m.codigo })} />
            </div>
            <TextInput size="xs" className="col-span-3" label="Cód. IBGE" value={e.codigoMunicipio ?? ''} onChange={(ev) => mudar(e.chave, { codigoMunicipio: ev.currentTarget.value })} maxLength={7} />
            <TextInput size="xs" className="col-span-6" label="Contato" value={e.contato ?? ''} onChange={(ev) => mudar(e.chave, { contato: ev.currentTarget.value })} />
            <TextInput size="xs" className="col-span-6" label="Telefone" value={e.telefone ?? ''} onChange={(ev) => mudar(e.chave, { telefone: ev.currentTarget.value })} />
          </div>
        </Paper>
      ))}
    </Stack>
  )
}

/** Mensagem padrão para avisos de gravação. */
export function avisarErro(e: any, titulo = 'Erro') {
  notifications.show({ color: 'red', title: titulo, message: e?.response?.data?.message || 'Falha ao gravar' })
}
