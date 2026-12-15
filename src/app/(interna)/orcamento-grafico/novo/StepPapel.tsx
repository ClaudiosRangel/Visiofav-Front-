'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Stack, Text, Select, NumberInput, Group, Badge, Loader, Paper, SimpleGrid, Alert,
  Button, Modal, TextInput, Table, ScrollArea, Center, ActionIcon, Tooltip, Switch,
} from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { IconLeaf, IconScale, IconStack2, IconAlertTriangle, IconScissors, IconX } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { notifications } from '@mantine/notifications'
import type { WizardFormData } from './page'

// ----------------------------------------------------------------------------
// Modelo de Faca (GCad) — tipo + modal de seleção.
// ----------------------------------------------------------------------------
interface ModeloFacaItem {
  id: string
  codigo: string
  clienteNome: string | null
  modelo: string
  servico: string
  larguraMm: number
  alturaMm: number
  repeticaoLinhas: number
  repeticaoColunas: number
  formatoCorteLarguraMm: number
  formatoCorteAlturaMm: number
  tipoCartucho: string | null
  suporteId: string | null
  gramatura: number | null
}

interface Props {
  formData: WizardFormData
  updateForm: (partial: Partial<WizardFormData>) => void
}

interface SuporteItem {
  id: string
  descricao: string
}

interface MaterialPapel {
  id: string
  descricao: string
  precoUnitario: number
  unidade: string
  gramatura?: number
}

/** Atualização do formData ao escolher um suporte (zera o papel vinculado). Função pura, usada pelo StepPapel e pelo botão NC. */
export function aplicarSuporteSelecionado(
  suporte: { id: string; descricao: string } | null,
): Partial<WizardFormData> {
  return suporte
    ? { suporteId: suporte.id, suporteNome: suporte.descricao, papelId: null, papelDescricao: '' }
    : { suporteId: null, suporteNome: '', papelId: null, papelDescricao: '' }
}

/** Papel informado: do cadastro (suporte + papel) ou avulso (descrição + preço). Puro. */
export function papelPreenchido(
  f: Pick<WizardFormData, 'suporteId' | 'papelId' | 'gramatura' | 'precoKg' | 'papelAvulso' | 'papelDescricao'>,
): boolean {
  if (!(f.gramatura > 0) || !(f.precoKg > 0)) return false
  if (f.papelAvulso) return !!f.papelDescricao?.trim()
  return !!f.suporteId && !!f.papelId
}

/**
 * Liga/desliga o papel avulso (não cadastrado). Ligado: sai do cadastro (sem suporte/papel) e o preço
 * passa a ser digitado; desligado: volta a escolher no cadastro. Puro.
 */
export function aplicarPapelAvulso(
  ligar: boolean,
  atual: Pick<WizardFormData, 'precoKg' | 'papelDescricao'>,
): Partial<WizardFormData> {
  if (ligar) {
    return {
      papelAvulso: true,
      suporteId: null,
      suporteNome: '',
      papelId: null,
      precoKgManual: atual.precoKg > 0 ? atual.precoKg : null,
    }
  }
  return { papelAvulso: false, papelDescricao: '', precoKgManual: null, precoKg: 0 }
}

/** Atualização do formData ao escolher o preço do papel/gramatura. Função pura, usada pelo StepPapel e pelo botão NC. */
export function aplicarPapelSelecionado(
  papel: { id: string; descricao: string; precoUnitario: number; gramatura?: number } | null,
): Partial<WizardFormData> {
  if (!papel) return { papelId: null }
  return {
    papelId: papel.id,
    papelDescricao: papel.descricao,
    precoKg: papel.precoUnitario,
    // Trocou o papel: volta ao preço do cadastro.
    precoKgManual: null,
    // gramatura do registro quando vier; senão não sobrescreve
    ...(papel.gramatura && papel.gramatura > 0 ? { gramatura: papel.gramatura } : {}),
  }
}

/** Suporte criado pelo botão NC: seleciona suporte e preço do papel exatamente como o StepPapel faria em duas escolhas seguidas. */
export function aplicarSuporteNcCriado(r: {
  suporteId: string
  precoId: string
  nome: string
  gramatura: number
  custoKg: number
}): Partial<WizardFormData> {
  return {
    ...aplicarSuporteSelecionado({ id: r.suporteId, descricao: r.nome }),
    ...aplicarPapelSelecionado({ id: r.precoId, descricao: r.nome, precoUnitario: r.custoKg, gramatura: r.gramatura }),
  }
}

export default function StepPapel({ formData, updateForm }: Props) {
  // ------------------------------------------------------------------
  // Nível 1 — Suporte (Papel/Cartão) — paridade Calcgraf. O suporte carrega o
  // CoefTinta (fator SPANKS) e serve de filtro para os preços do papel.
  // ------------------------------------------------------------------
  const [suportes, setSuportes] = useState<SuporteItem[]>([])
  const [loadingSuportes, setLoadingSuportes] = useState(false)
  const [termoSuporte, setTermoSuporte] = useState('')
  const [debouncedSuporte] = useDebouncedValue(termoSuporte, 300)

  // ------------------------------------------------------------------
  // Nível 2 — Preço do papel/gramatura vinculado ao suporte selecionado.
  // ------------------------------------------------------------------
  const [materiais, setMateriais] = useState<MaterialPapel[]>([])
  const [loading, setLoading] = useState(false)
  const [buscouPrecos, setBuscouPrecos] = useState(false)
  const [termoBusca, setTermoBusca] = useState('')
  const [debounced] = useDebouncedValue(termoBusca, 300)

  // Busca de suportes 100% server-side (mesmo padrão do papel: Select com
  // `filter` que não refiltra).
  useEffect(() => {
    const termo = debouncedSuporte.trim()
    setLoadingSuportes(true)
    api.get('/orcamento-grafico/suportes', {
      params: { limit: 50, ...(termo.length >= 2 ? { busca: termo } : {}) },
    })
      .then(({ data }) => {
        const items = (Array.isArray(data) ? data : data.data || []).map((s: any) => ({
          id: s.id,
          descricao: s.descricao,
        }))
        setSuportes(items)
      })
      .catch(() => setSuportes([]))
      .finally(() => setLoadingSuportes(false))
  }, [debouncedSuporte])

  // Preserva o suporte selecionado ao voltar o passo (injeta a option mesmo
  // sem busca).
  useEffect(() => {
    if (formData.suporteId && formData.suporteNome &&
        !suportes.some(s => s.id === formData.suporteId)) {
      setSuportes(prev => [
        { id: formData.suporteId!, descricao: formData.suporteNome! },
        ...prev,
      ])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.suporteId])

  // ------------------------------------------------------------------
  // Hidratação em EDIÇÃO: ao editar um item existente, o form chega com
  // `suporteId` preenchido porém `suporteNome` VAZIO (o item persiste só o id
  // do suporte, não o nome). Sem o nome, a option não é injetada e o Select
  // aparece vazio — embora o cálculo funcione. Aqui resolvemos o nome por id
  // no backend UMA única vez por suporteId (guardado por ref), populando a
  // lista + o `suporteNome` no form. Quem já vem com `suporteNome` preenchido
  // não é afetado. Só EXIBIÇÃO — não toca cálculo/persistência.
  // ------------------------------------------------------------------
  const suporteHidratadoRef = useRef<string | null>(null)
  useEffect(() => {
    const id = formData.suporteId
    if (!id) return
    // Já tem nome resolvido (seja do form, seja já na lista) → nada a fazer.
    if (formData.suporteNome) return
    if (suportes.some(s => s.id === id)) return
    // Evita refazer a busca para o mesmo id.
    if (suporteHidratadoRef.current === id) return
    suporteHidratadoRef.current = id

    api.get('/orcamento-grafico/suportes', { params: { limit: 100 } })
      .then(({ data }) => {
        const items = (Array.isArray(data) ? data : data.data || [])
        const encontrado = items.find((s: any) => s.id === id)
        if (encontrado) {
          setSuportes(prev => prev.some(s => s.id === id)
            ? prev
            : [{ id: encontrado.id, descricao: encontrado.descricao }, ...prev])
          updateForm({ suporteNome: encontrado.descricao })
        }
      })
      .catch(() => { /* exibição apenas — silenciar falha */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.suporteId, formData.suporteNome])

  // Busca de preços do papel SEMPRE filtrada pelo suporte selecionado (nível 2).
  useEffect(() => {
    if (!formData.suporteId) {
      setMateriais([])
      setBuscouPrecos(false)
      return
    }
    const termo = debounced.trim()
    setLoading(true)
    api.get('/orcamento-grafico/precos-mp', {
      params: {
        tipo: 'PAPEL',
        suporteId: formData.suporteId,
        comPreco: 'true', // só papéis com preço > 0 (o resto não serve p/ orçar)
        limit: 50,
        ...(termo.length >= 2 ? { busca: termo } : {}),
      },
    })
      .then(({ data }) => {
        const items = (Array.isArray(data) ? data : data.data || []).map((m: any) => ({
          id: m.id,
          descricao: m.descricao,
          precoUnitario: Number(m.precoUnitario),
          unidade: m.unidade,
          gramatura: m.gramatura != null ? Number(m.gramatura) : undefined,
        }))
        setMateriais(items)
      })
      .catch(() => setMateriais([]))
      .finally(() => {
        setLoading(false)
        setBuscouPrecos(true)
      })
  }, [debounced, formData.suporteId])

  // Se já há um papel selecionado (voltar ao passo), garante que ele apareça
  // na lista de options mesmo sem busca.
  useEffect(() => {
    if (formData.papelId && formData.papelDescricao &&
        !materiais.some(m => m.id === formData.papelId)) {
      setMateriais(prev => [
        { id: formData.papelId!, descricao: formData.papelDescricao, precoUnitario: formData.precoKg || 0, unidade: 'KG' },
        ...prev,
      ])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.papelId])

  // ------------------------------------------------------------------
  // Hidratação em EDIÇÃO (papel): rede de segurança caso o item venha com
  // `papelId` mas sem `papelDescricao` (o caminho normal persiste a descrição,
  // mas um item antigo/importado pode não tê-la). Resolve a descrição por id
  // via precos-mp (filtrando pelo suporte quando houver) UMA vez por papelId.
  // Só EXIBIÇÃO — não toca cálculo/persistência.
  // ------------------------------------------------------------------
  const papelHidratadoRef = useRef<string | null>(null)
  useEffect(() => {
    const id = formData.papelId
    if (!id) return
    if (formData.papelDescricao) return
    if (materiais.some(m => m.id === id)) return
    if (papelHidratadoRef.current === id) return
    papelHidratadoRef.current = id

    api.get('/orcamento-grafico/precos-mp', {
      params: {
        tipo: 'PAPEL',
        ...(formData.suporteId ? { suporteId: formData.suporteId } : {}),
        limit: 100,
      },
    })
      .then(({ data }) => {
        const items = (Array.isArray(data) ? data : data.data || [])
        const encontrado = items.find((m: any) => m.id === id)
        if (encontrado) {
          setMateriais(prev => prev.some(m => m.id === id)
            ? prev
            : [{
                id: encontrado.id,
                descricao: encontrado.descricao,
                precoUnitario: Number(encontrado.precoUnitario) || (formData.precoKg || 0),
                unidade: encontrado.unidade || 'KG',
                gramatura: encontrado.gramatura != null ? Number(encontrado.gramatura) : undefined,
              }, ...prev])
          updateForm({ papelDescricao: encontrado.descricao })
        }
      })
      .catch(() => { /* exibição apenas — silenciar falha */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.papelId, formData.papelDescricao, formData.suporteId])

  const handleSelectSuporte = (suporteId: string | null) => {
    const found = suportes.find(s => s.id === suporteId)
    // Troca de suporte zera o papel vinculado (os preços são re-buscados).
    updateForm(aplicarSuporteSelecionado(found ?? null))
    setBuscouPrecos(false)
  }

  const handleSelect = (papelId: string | null) => {
    const found = materiais.find(m => m.id === papelId)
    updateForm(aplicarPapelSelecionado(found ?? null))
  }

  // ------------------------------------------------------------------
  // Modelo de Faca (GCad) — botão "NC" / Selecionar Modelo. Abre um modal com
  // a lista de ModeloFaca (busca por cliente e modelo). Ao selecionar, grava
  // `modeloFacaId` no form (o encaixe real é aplicado pelo backend) e reflete
  // na tela as medidas/gramatura/suporte do modelo. Ver design §6.2.
  // ------------------------------------------------------------------
  const [modalGcad, setModalGcad] = useState(false)
  const [modelos, setModelos] = useState<ModeloFacaItem[]>([])
  const [loadingModelos, setLoadingModelos] = useState(false)
  const [buscaCliente, setBuscaCliente] = useState('')
  const [buscaModelo, setBuscaModelo] = useState('')
  const [debClienteGcad] = useDebouncedValue(buscaCliente, 300)
  const [debModeloGcad] = useDebouncedValue(buscaModelo, 300)
  // Descrição amigável do modelo selecionado (para o badge).
  const [modeloSelecionadoLabel, setModeloSelecionadoLabel] = useState('')

  useEffect(() => {
    if (!modalGcad) return
    setLoadingModelos(true)
    api.get('/orcamento-grafico/modelos-faca', {
      params: {
        limit: 50,
        cliente: debClienteGcad.trim() || undefined,
        modelo: debModeloGcad.trim() || undefined,
      },
    })
      .then(({ data }) => {
        const items = (Array.isArray(data) ? data : data.data || []) as ModeloFacaItem[]
        setModelos(items)
      })
      .catch(() => setModelos([]))
      .finally(() => setLoadingModelos(false))
  }, [modalGcad, debClienteGcad, debModeloGcad])

  const selecionarModelo = (m: ModeloFacaItem) => {
    // Grava o vínculo (persistido) + reflete a geometria do modelo na tela. O
    // encaixe/aproveitamento real é calculado no backend a partir do modelo.
    updateForm({
      modeloFacaId: m.id,
      medidas: {
        ...(formData.medidas || {}),
        largura: Number(m.larguraMm) || 0,
        altura: Number(m.alturaMm) || 0,
      },
      aproveitamentoManual: (Number(m.repeticaoLinhas) || 1) * (Number(m.repeticaoColunas) || 1),
      ...(m.suporteId ? { suporteId: m.suporteId } : {}),
      ...(m.gramatura && Number(m.gramatura) > 0 ? { gramatura: Number(m.gramatura) } : {}),
    })
    setModeloSelecionadoLabel(`${m.codigo} · ${m.modelo}`)
    setModalGcad(false)
    notifications.show({
      title: 'Modelo selecionado',
      message: `${m.modelo} (${m.codigo}) — ${m.repeticaoLinhas}×${m.repeticaoColunas} poses/folha`,
      color: 'green',
    })
  }

  const limparModelo = () => {
    updateForm({ modeloFacaId: null, aproveitamentoManual: null })
    setModeloSelecionadoLabel('')
  }

  function fmtMm(v: number) {
    return Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  }

  const optionsSuporte = suportes.map(s => ({ value: s.id, label: s.descricao }))
  const options = materiais.map(m => ({ value: m.id, label: m.descricao }))

  // Suporte selecionado, busca concluída e sem nenhum preço vinculado → bloqueia.
  const suporteSemPreco = !!formData.suporteId && buscouPrecos && !loading && materiais.length === 0

  return (
    <Stack gap="md">
      <div>
        <Text fw={600} size="lg">Papel / Cartão</Text>
        <Text size="sm" c="dimmed">
          Escolha primeiro o Suporte (ex.: &quot;Duplex 280&quot;, &quot;Triplex&quot;, &quot;Kraft&quot;) e,
          em seguida, o preço do papel/gramatura vinculado a ele.
        </Text>
      </div>

      {/* Botão "NC — Selecionar Modelo (GCad)" removido a pedido do usuário. O
          modal/lógica de GCad permanecem no código, mas sem ponto de entrada. */}

      <Switch
        label="Papel avulso (não cadastrado)"
        description="Digite a descrição, a gramatura e o preço só para este orçamento. O cadastro não muda."
        checked={!!formData.papelAvulso}
        onChange={(e) => updateForm(aplicarPapelAvulso(e.currentTarget.checked, formData))}
      />

      {formData.papelAvulso ? (
        <TextInput
          label="Descrição do papel"
          placeholder="Ex.: Stora Trambrite HS New 245"
          value={formData.papelDescricao}
          onChange={(e) => updateForm({ papelDescricao: e.currentTarget.value })}
          maxLength={200}
          required
        />
      ) : (
      <>
      {/* Nível 1 — Suporte */}
      <Select
        label="Suporte (Papel/Cartão)"
        placeholder="Digite para buscar (ex.: Duplex 280)"
        leftSection={loadingSuportes ? <Loader size={14} /> : <IconStack2 size={16} />}
        data={optionsSuporte}
        value={formData.suporteId}
        onChange={handleSelectSuporte}
        searchable
        searchValue={termoSuporte}
        onSearchChange={setTermoSuporte}
        // Desliga o filtro client-side do Mantine: o backend já filtrou.
        filter={({ options }) => options}
        nothingFoundMessage={
          loadingSuportes ? 'Buscando...' :
          termoSuporte.trim().length < 2 ? 'Digite ao menos 2 letras' :
          'Nenhum suporte encontrado'
        }
        comboboxProps={{ withinPortal: true }}
        clearable
      />

      {/* Nível 2 — Preço do papel vinculado ao suporte */}
      <Select
        label="Preço do Papel / Gramatura"
        placeholder={formData.suporteId ? 'Digite para buscar o papel' : 'Selecione um suporte primeiro'}
        leftSection={loading ? <Loader size={14} /> : <IconLeaf size={16} />}
        data={options}
        value={formData.papelId}
        onChange={handleSelect}
        disabled={!formData.suporteId}
        searchable
        searchValue={termoBusca}
        onSearchChange={setTermoBusca}
        // Desliga o filtro client-side do Mantine: o backend já filtrou.
        filter={({ options }) => options}
        nothingFoundMessage={
          loading ? 'Buscando...' :
          !formData.suporteId ? 'Selecione um suporte primeiro' :
          'Nenhum papel encontrado'
        }
        comboboxProps={{ withinPortal: true }}
        clearable
      />

      {suporteSemPreco && (
        <Alert color="orange" icon={<IconAlertTriangle size={16} />} title="Suporte sem preço vinculado">
          Este suporte não tem preço de papel vinculado. Cadastre o preço em Preços de
          Materiais (vinculando ao suporte) antes de prosseguir.
        </Alert>
      )}
      </>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <NumberInput
          label="Gramatura"
          description="Peso do papel em g/m²"
          placeholder="Ex: 300"
          leftSection={<IconScale size={14} />}
          value={formData.gramatura || ''}
          onChange={(val) => updateForm({ gramatura: typeof val === 'number' ? val : 0 })}
          min={0}
          max={2000}
          suffix=" g/m²"
        />

        <NumberInput
          label="Preço/kg"
          description={
            formData.precoKgManual != null && formData.precoKgManual > 0
              ? 'Digitado para este item (o cadastro não muda)'
              : 'Custo por quilograma'
          }
          placeholder="Ex: 4.50"
          prefix="R$ "
          value={formData.precoKg || ''}
          onChange={(val) => {
            const v = typeof val === 'number' ? val : 0
            // Digitado pelo usuário: vale para este item e entra no cálculo (não volta ao cadastro).
            updateForm({ precoKg: v, precoKgManual: v > 0 ? v : null })
          }}
          min={0}
          decimalScale={4}
        />
      </SimpleGrid>

      {formData.papelId && formData.precoKg > 0 && (
        <Paper p="sm" withBorder>
          <Group gap="md">
            {formData.suporteNome && (
              <Badge color="blue" variant="light" size="lg">
                {formData.suporteNome}
              </Badge>
            )}
            <Badge color="green" variant="light" size="lg">
              {formData.papelDescricao}
            </Badge>
            <Text size="sm" c="dimmed">
              R$ {formData.precoKg.toFixed(4)}/{materiais.find(m => m.id === formData.papelId)?.unidade || 'KG'}
            </Text>
          </Group>
        </Paper>
      )}

      {/* Modal de seleção de Modelo de Faca (GCad) */}
      <Modal
        opened={modalGcad}
        onClose={() => setModalGcad(false)}
        title="Seleção de Modelos (GCad)"
        size="xl"
        centered
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Selecione um modelo de faca para preencher a geometria/encaixe reais deste item.
            O cálculo do encaixe é aplicado no backend.
          </Text>
          <Group grow>
            <TextInput
              placeholder="Buscar por cliente..."
              value={buscaCliente}
              onChange={(e) => setBuscaCliente(e.currentTarget.value)}
            />
            <TextInput
              placeholder="Buscar por modelo..."
              value={buscaModelo}
              onChange={(e) => setBuscaModelo(e.currentTarget.value)}
            />
          </Group>

          {loadingModelos ? <Center py="xl"><Loader /></Center> : (
            <ScrollArea.Autosize mah={420}>
              <Table striped highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Cliente</Table.Th>
                    <Table.Th>Modelo</Table.Th>
                    <Table.Th>Serviço</Table.Th>
                    <Table.Th>Dimensões (mm)</Table.Th>
                    <Table.Th>Repetição</Table.Th>
                    <Table.Th>Formato de Corte (mm)</Table.Th>
                    <Table.Th>Tipo Cartucho</Table.Th>
                    <Table.Th>Suporte</Table.Th>
                    <Table.Th>Gramatura</Table.Th>
                    <Table.Th></Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {modelos.map((m) => (
                    <Table.Tr key={m.id}>
                      <Table.Td>{m.clienteNome || '—'}</Table.Td>
                      <Table.Td fw={500}>{m.modelo}</Table.Td>
                      <Table.Td>{m.servico}</Table.Td>
                      <Table.Td>{fmtMm(m.larguraMm)} × {fmtMm(m.alturaMm)}</Table.Td>
                      <Table.Td>
                        <Badge variant="light" color="grape">
                          {m.repeticaoLinhas} × {m.repeticaoColunas}
                        </Badge>
                      </Table.Td>
                      <Table.Td>{fmtMm(m.formatoCorteLarguraMm)} × {fmtMm(m.formatoCorteAlturaMm)}</Table.Td>
                      <Table.Td c="dimmed">{m.tipoCartucho || '—'}</Table.Td>
                      <Table.Td c="dimmed">{m.suporteId ? 'Vinculado' : '—'}</Table.Td>
                      <Table.Td c="dimmed">{m.gramatura != null ? `${fmtMm(m.gramatura)} g/m²` : '—'}</Table.Td>
                      <Table.Td>
                        <Button size="xs" variant="light" onClick={() => selecionarModelo(m)}>
                          Selecionar
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                  {modelos.length === 0 && (
                    <Table.Tr>
                      <Table.Td colSpan={10}>
                        <Text ta="center" c="dimmed" py="md">Nenhum modelo de faca encontrado</Text>
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </ScrollArea.Autosize>
          )}
        </Stack>
      </Modal>
    </Stack>
  )
}
