'use client'

/**
 * JanelaImpressaoPlano — "Detalhes…" da impressão de um Plano do Cálculo.
 * Centro de produção (obrigatório, só máquinas de impressão), cores, tira/retira, lavagens e chapas
 * (quantidade × jogos; vazio = nº de cores × 1). As alterações voltam para a janela do Plano, que grava
 * e recalcula ao salvar.
 */
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Checkbox, Group, Modal, NumberInput, Paper, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core'

import { coresDaImpressao, textoFormato, totalChapas, type CentroOpcao, type FolhaApi, type ImpressaoFolha } from './editor-calculo'

export interface JanelaImpressaoPlanoProps {
  folha: FolhaApi
  impressao: ImpressaoFolha
  tiraRetira: boolean
  centros: CentroOpcao[]
  editavel: boolean
  onFechar: () => void
  onAplicar: (impressao: ImpressaoFolha, tiraRetira: boolean) => void
}

const n = (v: string | number) => (v === '' || v == null ? null : Number(v))

export default function JanelaImpressaoPlano({ folha, impressao, tiraRetira, centros, editavel, onFechar, onAplicar }: JanelaImpressaoPlanoProps) {
  const [imp, setImp] = useState<ImpressaoFolha>(impressao)
  const [tr, setTr] = useState(tiraRetira)
  useEffect(() => { setImp(impressao); setTr(tiraRetira) }, [impressao, tiraRetira])

  const ro = !editavel
  const opcoes = centros.filter((c) => c.impressao).map((c) => ({ value: c.id, label: c.nome }))
  const cores = coresDaImpressao(imp)
  const chapas = totalChapas(imp.chapasQuantidade, imp.chapasJogos, cores)
  const semMaquina = !imp.maquinaId
  const set = (p: Partial<ImpressaoFolha>) => setImp((x) => ({ ...x, ...p }))
  const digitado = (v: unknown) => (v != null && v !== '' ? <Badge size="xs" color="orange" variant="light">digitado</Badge> : null)

  return (
    <Modal opened onClose={onFechar} size="lg" centered title={<Text fw={700}>Impressão — {folha.nomeExibido}</Text>}>
      <Stack gap="sm">
        <Select
          label="Centro de produção"
          placeholder="Escolha a máquina de impressão"
          data={opcoes}
          value={imp.maquinaId ?? null}
          onChange={(v) => set({ maquinaId: v })}
          searchable
          required
          disabled={ro}
          error={semMaquina ? 'Obrigatório para calcular' : undefined}
        />
        {opcoes.length === 0 && (
          <Alert color="yellow" variant="light">Nenhuma máquina de impressão com formato de folha cadastrado.</Alert>
        )}

        <Paper withBorder p="sm" radius="md">
          <SimpleGrid cols={3} spacing="xs">
            <TextInput label="Cores" placeholder="5x0" value={imp.cores ?? ''} onChange={(e) => set({ cores: e.currentTarget.value })} readOnly={ro} />
            <TextInput label="Processo" placeholder="Offset Plana" value={imp.processoImpressao ?? ''} onChange={(e) => set({ processoImpressao: e.currentTarget.value })} readOnly={ro} />
            <Checkbox mt={28} label="Tira/retira" checked={tr} onChange={(e) => setTr(e.currentTarget.checked)} disabled={ro} />
            <NumberInput
              label="Quant. de lavagens"
              description={`Vazio = ${cores} (nº de cores)`}
              value={imp.lavagens ?? ''}
              onChange={(v) => set({ lavagens: n(v) })}
              min={0}
              readOnly={ro}
              rightSection={digitado(imp.lavagens)}
              rightSectionWidth={imp.lavagens != null ? 70 : undefined}
            />
          </SimpleGrid>
        </Paper>

        <Paper withBorder p="sm" radius="md">
          <Text fw={600} size="sm" mb="xs">Chapas</Text>
          <SimpleGrid cols={3} spacing="xs">
            <NumberInput
              label="Quantidade"
              description={`Vazio = ${cores} (nº de cores)`}
              value={imp.chapasQuantidade ?? ''}
              onChange={(v) => set({ chapasQuantidade: n(v) })}
              min={0}
              readOnly={ro}
              rightSection={digitado(imp.chapasQuantidade)}
              rightSectionWidth={imp.chapasQuantidade != null ? 70 : undefined}
            />
            <NumberInput
              label="Jogos"
              description="Vazio = 1"
              value={imp.chapasJogos ?? ''}
              onChange={(v) => set({ chapasJogos: n(v) })}
              min={0}
              readOnly={ro}
              rightSection={digitado(imp.chapasJogos)}
              rightSectionWidth={imp.chapasJogos != null ? 70 : undefined}
            />
            <Stack gap={0} mt={4}>
              <Text size="xs" c="dimmed">Total de chapas</Text>
              <Text fw={700}>{chapas} un</Text>
              <Text size="xs" c="dimmed">custo fixo × preço da chapa da máquina</Text>
            </Stack>
          </SimpleGrid>
        </Paper>

        <Group gap="lg">
          <Text size="sm" c="dimmed">Tiragem: {(folha.tiragem ?? '—').toLocaleString('pt-BR')}</Text>
          <Text size="sm" c="dimmed">Formato de corte: {textoFormato(folha.formatoFolhaLarguraMm, folha.formatoFolhaAlturaMm)}</Text>
        </Group>

        <Group justify="flex-end">
          <Button variant="default" onClick={onFechar}>{editavel ? 'Cancelar' : 'Fechar'}</Button>
          {editavel && <Button onClick={() => onAplicar(imp, tr)}>Aplicar</Button>}
        </Group>
        {editavel && <Text size="xs" c="dimmed" ta="right">Depois de aplicar, salve o plano para recalcular.</Text>}
      </Stack>
    </Modal>
  )
}
