'use client'

import { useEffect, useState } from 'react'
import { Title, Stack, Group, Button, Badge, Text, Modal, TextInput, Select, NumberInput, ActionIcon, Divider, SimpleGrid, Switch } from '@mantine/core'
import { IconPlus, IconEdit, IconPower, IconGauge } from '@tabler/icons-react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { notifications } from '@mantine/notifications'
import { DataTablePadrao } from '@/components/ui/DataTablePadrao'

export default function CentrosProducaoPage() {
  const router = useRouter()
  useEffect(() => { document.title = 'PCP - Centros de Produção' }, [])

  const [data, setData] = useState<any[]>([])
  const [tiposProcesso, setTiposProcesso] = useState<any[]>([])
  const [turnos, setTurnos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  // Por padrão a lista mostra só os centros ATIVOS (padrão de mercado em
  // cadastros: inativos ficam ocultos até o usuário pedir). O toggle
  // "Mostrar inativos" traz os inativos de volta para reativar/consultar.
  const [mostrarInativos, setMostrarInativos] = useState(false)
  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<any>(null)
  const [form, setForm] = useState({ codigo: '', descricao: '', tipo: 'MAQUINA', tipoProcessoId: null as string | null, turnoProducaoId: null as string | null, capacidadeHora: 0, custoHora: 0, velocidade: 0, unidadeVelocidade: null as string | null, formatoFolhaLargura: 0, formatoFolhaAltura: 0, formatoMinLarguraMm: 0, formatoMinAlturaMm: 0, formatoMaxLarguraMm: 0, formatoMaxAlturaMm: 0, pincaMm: 0, acertoPorCorMin: 0, tempoSetupMin: 0, acertoPorEntradaMin: 0, acertoEntradaVernizMin: 0, tempoMinimoProducaoMin: 0, disponivelProgramacao: true, disponivelQuadroProducao: true, permiteProducaoSimultanea: false, modoContagem: 'QUANTIDADE', contadorZeraDiariamente: false })

  async function carregar() {
    setLoading(true)
    try {
      const [resCentros, resTipos, resTurnos] = await Promise.all([
        // status='true' lista só ativos; sem o param, traz todos (ativos+inativos).
        api.get('/centros-producao', { params: { limit: 100, ...(mostrarInativos ? {} : { status: 'true' }) } }),
        api.get('/tipos-processo', { params: { status: 'true' } }),
        api.get('/turnos-producao', { params: { limit: 50 } }),
      ])
      setData(resCentros.data.data || [])
      setTiposProcesso(resTipos.data.data || [])
      setTurnos(resTurnos.data.data || resTurnos.data || [])
    }
    catch {} finally { setLoading(false) }
  }

  useEffect(() => { carregar() }, [mostrarInativos])

  function abrirNovo() { setEditando(null); setForm({ codigo: '', descricao: '', tipo: 'MAQUINA', tipoProcessoId: null, turnoProducaoId: null, capacidadeHora: 0, custoHora: 0, velocidade: 0, unidadeVelocidade: null, formatoFolhaLargura: 0, formatoFolhaAltura: 0, formatoMinLarguraMm: 0, formatoMinAlturaMm: 0, formatoMaxLarguraMm: 0, formatoMaxAlturaMm: 0, pincaMm: 0, acertoPorCorMin: 0, tempoSetupMin: 0, acertoPorEntradaMin: 0, acertoEntradaVernizMin: 0, tempoMinimoProducaoMin: 0, disponivelProgramacao: true, disponivelQuadroProducao: true, permiteProducaoSimultanea: false, modoContagem: 'QUANTIDADE', contadorZeraDiariamente: false }); setModalAberto(true) }
  function abrirEdicao(item: any) { setEditando(item); setForm({ codigo: item.codigo, descricao: item.descricao, tipo: item.tipo, tipoProcessoId: item.tipoProcessoId || null, turnoProducaoId: item.turnoProducaoId || null, capacidadeHora: Number(item.capacidadeHora) || 0, custoHora: Number(item.custoHora) || 0, velocidade: Number(item.velocidade) || 0, unidadeVelocidade: item.unidadeVelocidade || null, formatoFolhaLargura: Number(item.formatoFolhaLargura) || 0, formatoFolhaAltura: Number(item.formatoFolhaAltura) || 0, formatoMinLarguraMm: Number(item.formatoMinLarguraMm) || 0, formatoMinAlturaMm: Number(item.formatoMinAlturaMm) || 0, formatoMaxLarguraMm: Number(item.formatoMaxLarguraMm) || 0, formatoMaxAlturaMm: Number(item.formatoMaxAlturaMm) || 0, pincaMm: Number(item.pincaMm) || 0, acertoPorCorMin: Number(item.acertoPorCorMin) || 0, tempoSetupMin: Number(item.tempoSetupMin) || 0, acertoPorEntradaMin: Number(item.acertoPorEntradaMin) || 0, acertoEntradaVernizMin: Number(item.acertoEntradaVernizMin) || 0, tempoMinimoProducaoMin: Number(item.tempoMinimoProducaoMin) || 0, disponivelProgramacao: item.disponivelProgramacao ?? true, disponivelQuadroProducao: item.disponivelQuadroProducao ?? true, permiteProducaoSimultanea: item.permiteProducaoSimultanea ?? false, modoContagem: item.modoContagem || 'QUANTIDADE', contadorZeraDiariamente: item.contadorZeraDiariamente ?? false }); setModalAberto(true) }

  async function salvar() {
    if (!form.tipoProcessoId) {
      notifications.show({ title: 'Erro', message: 'Selecione o Tipo de Processo', color: 'red' })
      return
    }
    try {
      if (editando) { await api.put(`/centros-producao/${editando.id}`, form) }
      else { await api.post('/centros-producao', form) }
      notifications.show({ title: 'Salvo', message: '', color: 'green' })
      setModalAberto(false); carregar()
    } catch (err: any) { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) }
  }

  async function toggleStatus(item: any) {
    try {
      await api.patch(`/centros-producao/${item.id}/${item.status ? 'inativar' : 'ativar'}`)
      carregar()
    } catch {}
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Title order={3}>Centros de Produção</Title>
        <Group gap="md">
          <Switch
            label="Mostrar inativos"
            checked={mostrarInativos}
            onChange={(e) => setMostrarInativos(e.currentTarget.checked)}
          />
          <Button leftSection={<IconPlus size={16} />} onClick={abrirNovo}>Novo Centro</Button>
        </Group>
      </Group>

      <DataTablePadrao
        dados={data}
        carregando={loading}
        buscaPlaceholder="Buscar por código, descrição ou processo..."
        camposBusca={['codigo', 'descricao', 'tipoProcesso.descricao']}
        ordenacaoInicial={{ columnAccessor: 'codigo', direction: 'asc' }}
        textoVazio="Nenhum centro encontrado"
        colunas={[
          { accessor: 'codigo', title: 'Código', sortable: true, width: 100 },
          { accessor: 'descricao', title: 'Descrição', sortable: true },
          {
            accessor: 'tipo', title: 'Tipo', sortable: true, width: 120,
            render: (item: any) => <Badge variant="light">{item.tipo}</Badge>,
          },
          {
            accessor: 'tipoProcesso.descricao', title: 'Processo', sortable: true,
            render: (item: any) => <Badge variant="light" color="teal">{item.tipoProcesso?.descricao || '—'}</Badge>,
          },
          {
            accessor: 'modoContagem', title: 'Contagem', width: 140,
            render: (item: any) =>
              item.modoContagem === 'CONTADOR' ? (
                <Badge variant="light" color="teal" title={item.contadorZeraDiariamente ? 'Zera diariamente' : undefined}>
                  Contador{item.contadorZeraDiariamente ? ' (zera/dia)' : ''}
                </Badge>
              ) : <Text size="xs" c="dimmed">Quantidade</Text>,
          },
          {
            accessor: 'turnoProducao.descricao', title: 'Turno',
            render: (item: any) =>
              item.turnoProducao ? (
                <Badge variant="light" color="indigo">{item.turnoProducao.descricao} ({item.turnoProducao.horaInicio}-{item.turnoProducao.horaFim})</Badge>
              ) : <Text size="xs" c="dimmed">24h</Text>,
          },
          {
            accessor: 'custoHora', title: 'Custo/h', width: 100, sortable: true,
            render: (item: any) => Number(item.custoHora) ? `R$ ${Number(item.custoHora).toLocaleString('pt-BR')}` : '—',
          },
          {
            accessor: 'capacidadeHora', title: 'Cap/h', width: 90, sortable: true,
            render: (item: any) => Number(item.capacidadeHora) || '—',
          },
          {
            accessor: 'status', title: 'Status', width: 160, sortable: true,
            render: (item: any) => (
              <Group gap={4}>
                <Badge color={item.status ? 'green' : 'red'}>{item.status ? 'Ativo' : 'Inativo'}</Badge>
                {item.disponivelProgramacao === false && (
                  <Badge color="gray" variant="light" title="Não aparece no painel de Programação">Fora Prog.</Badge>
                )}
              </Group>
            ),
          },
          {
            accessor: 'acoes', title: '', width: 100,
            render: (item: any) => (
              <Group gap={4}>
                {item.modoContagem === 'CONTADOR' && (
                  <ActionIcon variant="subtle" color="teal" title="Histórico de contagem" onClick={() => router.push(`/pcp/cadastros/centros/${item.id}/contador`)}><IconGauge size={16} /></ActionIcon>
                )}
                <ActionIcon variant="subtle" onClick={() => abrirEdicao(item)}><IconEdit size={16} /></ActionIcon>
                <ActionIcon variant="subtle" color={item.status ? 'red' : 'green'} onClick={() => toggleStatus(item)}><IconPower size={16} /></ActionIcon>
              </Group>
            ),
          },
        ]}
      />

      <Modal opened={modalAberto} onClose={() => setModalAberto(false)} title={editando ? 'Editar Centro' : 'Novo Centro'} centered>
        <Stack gap="md">
          <TextInput label="Código" value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.currentTarget.value })} required />
          <TextInput label="Descrição" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.currentTarget.value })} required />
          <Select label="Tipo" data={['MAQUINA', 'SETOR', 'LINHA']} value={form.tipo} onChange={(v) => setForm({ ...form, tipo: v || 'MAQUINA' })} />
          <Select
            label="Tipo de Processo"
            placeholder="Selecione o processo"
            data={tiposProcesso.map((t) => ({ value: t.id, label: t.descricao }))}
            value={form.tipoProcessoId}
            onChange={(v) => setForm({ ...form, tipoProcessoId: v })}
            required
            nothingFoundMessage="Nenhum tipo cadastrado — cadastre em Cadastros → Tipo de Processo"
          />
          <Select
            label="Turno Operacional"
            placeholder="24h (sem restrição)"
            description="Define quando esta máquina opera — usado no Gantt para projetar horários reais"
            data={turnos.map((t: any) => ({ value: t.id, label: `${t.descricao} (${t.horaInicio}-${t.horaFim})` }))}
            value={form.turnoProducaoId}
            onChange={(v) => setForm({ ...form, turnoProducaoId: v })}
            clearable
            nothingFoundMessage="Nenhum turno cadastrado — cadastre em Cadastros → Turnos"
          />
          <Group grow>
            <NumberInput label="Capacidade/Hora" value={form.capacidadeHora} onChange={(v) => setForm({ ...form, capacidadeHora: typeof v === 'number' ? v : 0 })} min={0} />
            <NumberInput label="Custo/Hora (R$)" value={form.custoHora} onChange={(v) => setForm({ ...form, custoHora: typeof v === 'number' ? v : 0 })} min={0} decimalScale={2} />
          </Group>

          <Switch
            label="Disponível na Programação"
            description="Quando desligado, este centro não aparece no painel de Programação"
            checked={form.disponivelProgramacao}
            onChange={(e) => setForm({ ...form, disponivelProgramacao: e.currentTarget.checked })}
          />

          <Switch
            label="Aparece no Quadro de Produção (TV)"
            description="Quando desligado, este centro não aparece no Quadro de Produção, mesmo disponível na Programação (ex.: filas organizacionais como Fila Colagem)"
            checked={form.disponivelQuadroProducao}
            onChange={(e) => setForm({ ...form, disponivelQuadroProducao: e.currentTarget.checked })}
          />

          <Switch
            label="Permite produzir mais de uma OP ao mesmo tempo"
            description="Desligado (padrão): só uma OP pode estar em andamento nesta máquina. Ligue para serviços manuais, filas e terceirizados."
            checked={form.permiteProducaoSimultanea}
            onChange={(e) => setForm({ ...form, permiteProducaoSimultanea: e.currentTarget.checked })}
          />

          <Divider label="Contagem de Produção" labelPosition="left" mt="sm" />

          <Select
            label="Modo de Contagem"
            description="Como a Produção é apontada neste centro (Perda/Retrabalho sempre por quantidade)"
            data={[
              { value: 'QUANTIDADE', label: 'Quantidade' },
              { value: 'CONTADOR', label: 'Contador de máquina' },
            ]}
            value={form.modoContagem}
            onChange={(v) => setForm({ ...form, modoContagem: v || 'QUANTIDADE' })}
            allowDeselect={false}
          />

          {form.modoContagem === 'CONTADOR' && (
            <Switch
              label="Contador zera diariamente"
              description="O display reseta no início do 1º turno do dia — a 1ª leitura do dia parte de 0"
              checked={form.contadorZeraDiariamente}
              onChange={(e) => setForm({ ...form, contadorZeraDiariamente: e.currentTarget.checked })}
            />
          )}

          <Divider label="Parâmetros de Orçamento" labelPosition="left" mt="sm" />

          <Group grow>
            <NumberInput label="Velocidade" value={form.velocidade} onChange={(v) => setForm({ ...form, velocidade: typeof v === 'number' ? v : 0 })} min={0} decimalScale={2} />
            <Select
              label="Unidade de Velocidade"
              placeholder="Selecione"
              data={[
                { value: 'FOLHAS_HORA', label: 'Folhas/Hora' },
                { value: 'METROS_HORA', label: 'Metros/Hora' },
                { value: 'UNIDADES_HORA', label: 'Unidades/Hora' },
              ]}
              value={form.unidadeVelocidade}
              onChange={(v) => setForm({ ...form, unidadeVelocidade: v })}
              clearable
            />
          </Group>

          <SimpleGrid cols={3}>
            <NumberInput label="Formato Folha — Largura (mm)" value={form.formatoFolhaLargura} onChange={(v) => setForm({ ...form, formatoFolhaLargura: typeof v === 'number' ? v : 0 })} min={0} />
            <NumberInput label="Formato Folha — Altura (mm)" value={form.formatoFolhaAltura} onChange={(v) => setForm({ ...form, formatoFolhaAltura: typeof v === 'number' ? v : 0 })} min={0} />
            <NumberInput label="Pinça (mm)" value={form.pincaMm} onChange={(v) => setForm({ ...form, pincaMm: typeof v === 'number' ? v : 0 })} min={0} decimalScale={2} />
          </SimpleGrid>

          {/* Faixa de folha aceita pela máquina: orçamento e OP com folha fora daqui são bloqueados. */}
          <Text size="sm" fw={500} mt="xs">Formato da folha aceito (mm)</Text>
          <Text size="xs" c="dimmed" mt={-6}>
            Orçamento e OP com folha fora desta faixa são bloqueados (vale a folha em qualquer orientação). Deixe 0 para não limitar.
          </Text>
          <SimpleGrid cols={4}>
            <NumberInput label="Mínimo — Largura" value={form.formatoMinLarguraMm} onChange={(v) => setForm({ ...form, formatoMinLarguraMm: typeof v === 'number' ? v : 0 })} min={0} allowDecimal={false} />
            <NumberInput label="Mínimo — Altura" value={form.formatoMinAlturaMm} onChange={(v) => setForm({ ...form, formatoMinAlturaMm: typeof v === 'number' ? v : 0 })} min={0} allowDecimal={false} />
            <NumberInput label="Máximo — Largura" value={form.formatoMaxLarguraMm} onChange={(v) => setForm({ ...form, formatoMaxLarguraMm: typeof v === 'number' ? v : 0 })} min={0} allowDecimal={false} />
            <NumberInput label="Máximo — Altura" value={form.formatoMaxAlturaMm} onChange={(v) => setForm({ ...form, formatoMaxAlturaMm: typeof v === 'number' ? v : 0 })} min={0} allowDecimal={false} />
          </SimpleGrid>
          {((form.formatoMinLarguraMm > 0 && form.formatoMaxLarguraMm > 0 && form.formatoMinLarguraMm > form.formatoMaxLarguraMm) ||
            (form.formatoMinAlturaMm > 0 && form.formatoMaxAlturaMm > 0 && form.formatoMinAlturaMm > form.formatoMaxAlturaMm)) && (
            <Text size="xs" c="red">O mínimo não pode ser maior que o máximo.</Text>
          )}

          {/* Orçamento Gráfico — Custo de Transformação (impressão offset).
              Acerto por cor + setup fixo. Deixe em 0 para usar o cálculo legado. */}
          <SimpleGrid cols={2}>
            <NumberInput label="Acerto por cor (min)" description="Impressão: min de acerto por cor (ex.: 25)" value={form.acertoPorCorMin} onChange={(v) => setForm({ ...form, acertoPorCorMin: typeof v === 'number' ? v : 0 })} min={0} decimalScale={2} />
            <NumberInput label="Setup fixo / 1º acerto (min)" value={form.tempoSetupMin} onChange={(v) => setForm({ ...form, tempoSetupMin: typeof v === 'number' ? v : 0 })} min={0} decimalScale={2} />
            <NumberInput
              label="Acerto por entrada de cor (min)"
              description="Por passada da folha com cor. Preenchido, o orçamento calcula as entradas (cores + verniz ÷ cores da máquina)"
              value={form.acertoPorEntradaMin}
              onChange={(v) => setForm({ ...form, acertoPorEntradaMin: typeof v === 'number' ? v : 0 })}
              min={0}
              decimalScale={2}
            />
            <NumberInput
              label="Acerto da entrada só de verniz (min)"
              description="Passada só de verniz. Vazio = igual ao acerto por entrada"
              value={form.acertoEntradaVernizMin}
              onChange={(v) => setForm({ ...form, acertoEntradaVernizMin: typeof v === 'number' ? v : 0 })}
              min={0}
              decimalScale={2}
            />
            <NumberInput
              label="Tempo mínimo de produção (min)"
              description="Orçamento: a produção (sem o acerto) nunca fica abaixo deste tempo. Vazio = sem mínimo"
              value={form.tempoMinimoProducaoMin}
              onChange={(v) => setForm({ ...form, tempoMinimoProducaoMin: typeof v === 'number' ? v : 0 })}
              min={0}
              decimalScale={2}
            />
          </SimpleGrid>

          <Button onClick={salvar} fullWidth>{editando ? 'Salvar' : 'Criar'}</Button>
        </Stack>
      </Modal>
    </Stack>
  )
}
