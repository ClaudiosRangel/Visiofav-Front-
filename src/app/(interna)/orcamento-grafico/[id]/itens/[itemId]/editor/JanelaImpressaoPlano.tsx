'use client'

/**
 * JanelaImpressaoPlano — "Detalhes…" da impressão de um Plano do Cálculo, no mesmo formato da janela das
 * demais máquinas: centro de produção, tiragem, produção/hora, entradas, repetições e acerto (vêm
 * calculados pela máquina escolhida e podem ser alterados), mais o bloco próprio da impressão (cores,
 * processo, tira/retira, lavagens e chapas). As alterações voltam para a janela do Plano, que grava e
 * recalcula ao salvar.
 */
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Checkbox, Group, Modal, NumberInput, Paper, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core'

import { coresDaImpressao, textoFormato, textoMontagemDaFolha, totalChapas, type CentroOpcao, type FolhaApi, type ImpressaoFolha } from './editor-calculo'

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

/** Minutos → h:mm. */
function hhmm(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(Number(min))) return '—'
  const m = Math.round(Number(min))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export default function JanelaImpressaoPlano({ folha, impressao, tiraRetira, centros, editavel, onFechar, onAplicar }: JanelaImpressaoPlanoProps) {
  const [imp, setImp] = useState<ImpressaoFolha>(impressao)
  const [tr, setTr] = useState(tiraRetira)
  useEffect(() => { setImp(impressao); setTr(tiraRetira) }, [impressao, tiraRetira])

  const ro = !editavel
  const opcoes = centros.filter((c) => c.impressao).map((c) => ({ value: c.id, label: c.nome }))
  const cores = coresDaImpressao(imp)
  const chapas = totalChapas(imp.chapasQuantidade, imp.chapasJogos, cores)
  const semMaquina = !imp.maquinaId
  const calc = folha.impressaoCalculada ?? {}
  // Máquina trocada nesta janela: o calculado é o da máquina anterior até salvar o plano.
  const maquinaMudou = (imp.maquinaId ?? null) !== (impressao.maquinaId ?? null)
  const set = (p: Partial<ImpressaoFolha>) => setImp((x) => ({ ...x, ...p }))
  const desc = (digitado: unknown, calculado: unknown) =>
    digitado != null && digitado !== '' ? 'Digitado' : calculado != null && !maquinaMudou ? 'Calculado' : undefined
  const val = (digitado: number | null | undefined, calculado: number | null | undefined) =>
    digitado ?? (maquinaMudou ? '' : (calculado ?? ''))
  const digitado = (v: unknown) => (v != null && v !== '' ? <Badge size="xs" color="orange" variant="light">digitado</Badge> : null)
  const aproveitamento = folha.aproveitamento ?? folha.resultadoCalculo?.encaixe?.aproveitamento ?? null
  // Montagem como foi digitada no item (ex.: 3x3), quando dá as mesmas peças por folha; senão N x 1.
  const montagemTexto = textoMontagemDaFolha(folha)

  // Só grava como digitado o que difere do calculado (abrir e aplicar sem mexer não trava valores).
  const aplicar = () => {
    const limpo: ImpressaoFolha = { ...imp }
    const igual = (a: unknown, b: unknown) => a != null && b != null && Number(a) === Number(b)
    if (limpo.producaoHora == null || igual(limpo.producaoHora, calc.producaoHora)) delete limpo.producaoHora
    if (limpo.entradas == null || Number(limpo.entradas) <= 1) delete limpo.entradas
    if (limpo.tempoAcertoMin == null || igual(limpo.tempoAcertoMin, calc.tempoAcertoMin)) delete limpo.tempoAcertoMin
    onAplicar(limpo, tr)
  }

  return (
    <Modal opened onClose={onFechar} size="lg" centered title={<Text fw={700}>Impressão: {imp.processoImpressao || 'Impressão'} — {folha.nomeExibido}</Text>}>
      <Stack gap="sm">
        <Text size="xs" c="dimmed">Os campos vêm calculados pela máquina escolhida (produção/hora pela tiragem, acerto pelas cores e jogos de chapa). Altere para usar outro valor; o que for digitado muda o preço.</Text>
        <SimpleGrid cols={2} spacing="xs">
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
          <TextInput label="Processo" placeholder="Offset Plana" value={imp.processoImpressao ?? ''} onChange={(e) => set({ processoImpressao: e.currentTarget.value })} readOnly={ro} />
        </SimpleGrid>
        {opcoes.length === 0 && (
          <Alert color="yellow" variant="light">Nenhuma máquina de impressão com formato de folha cadastrado.</Alert>
        )}
        {maquinaMudou && (
          <Alert color="blue" variant="light">Máquina trocada: os valores calculados da nova máquina aparecem depois de salvar o plano.</Alert>
        )}

        <SimpleGrid cols={3} spacing="xs">
          <NumberInput label="Tiragem" description="Do plano" value={calc.tiragem ?? folha.tiragem ?? ''} readOnly thousandSeparator="." decimalSeparator="," />
          <NumberInput
            label="Produção/hora"
            description={desc(imp.producaoHora, calc.producaoHora)}
            value={val(imp.producaoHora, calc.producaoHora)}
            onChange={(v) => set({ producaoHora: n(v) })}
            readOnly={ro}
            thousandSeparator="."
            decimalSeparator=","
          />
          <NumberInput
            label="Entradas"
            description={desc(imp.entradas, 1)}
            value={imp.entradas ?? 1}
            onChange={(v) => set({ entradas: n(v) })}
            min={1}
            readOnly={ro}
          />
          <TextInput label="Repetições" description="Montagem do plano" value={montagemTexto} readOnly />
          <NumberInput
            label="Tempo de acerto (min)"
            description={desc(imp.tempoAcertoMin, calc.tempoAcertoMin) ? `${desc(imp.tempoAcertoMin, calc.tempoAcertoMin)} · ${hhmm(imp.tempoAcertoMin ?? calc.tempoAcertoMin)}` : undefined}
            value={val(imp.tempoAcertoMin, calc.tempoAcertoMin)}
            onChange={(v) => set({ tempoAcertoMin: n(v) })}
            min={0}
            readOnly={ro}
            decimalSeparator=","
          />
          <TextInput label="Tempo de produção" description={calc.folhas != null ? `${calc.folhas.toLocaleString('pt-BR')} folhas` : undefined} value={hhmm(calc.tempoProducaoMin)} readOnly />
        </SimpleGrid>

        <Paper withBorder p="sm" radius="md">
          <Text fw={600} size="sm" mb="xs">Impressão</Text>
          <SimpleGrid cols={3} spacing="xs">
            <TextInput label="Cores" placeholder="5x0" value={imp.cores ?? ''} onChange={(e) => set({ cores: e.currentTarget.value })} readOnly={ro} />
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
            <Checkbox mt={28} label="Tira/retira" checked={tr} onChange={(e) => setTr(e.currentTarget.checked)} disabled={ro} />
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
              description="Vazio = 1 · cada jogo a mais soma a troca de chapas no acerto"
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

        <Text size="sm" c="dimmed">Formato de corte: {textoFormato(folha.formatoFolhaLarguraMm, folha.formatoFolhaAlturaMm)}</Text>

        <Group justify="flex-end">
          <Button variant="default" onClick={onFechar}>{editavel ? 'Cancelar' : 'Fechar'}</Button>
          {editavel && <Button onClick={aplicar}>Aplicar</Button>}
        </Group>
        {editavel && <Text size="xs" c="dimmed" ta="right">Depois de aplicar, salve o plano para recalcular.</Text>}
      </Stack>
    </Modal>
  )
}
