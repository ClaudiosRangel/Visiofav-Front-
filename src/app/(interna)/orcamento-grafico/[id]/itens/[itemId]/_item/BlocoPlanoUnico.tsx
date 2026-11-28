'use client'

/**
 * BlocoPlanoUnico — "Impressão e suporte" do Item de PLANO ÚNICO (plano implícito, sem grid de planos).
 *
 * Só aparece quando `layout.estrutura = PLANO_UNICO`; cada campo segue `layout.planoUnico.campos`
 * (cadastro do produto), nunca nome de produto. Campos: Cores (`NxM`), Processo de Impressão (com
 * botões Pré e cadeado), Cobertura de Tinta, Fabricante, Suporte, Fornecido, Microondulado, Fibra,
 * Montagem e Formato de Corte (somente leitura) e Ajuste Corte Micro (mm) com o botão
 * "Propriedades/Preview" ao lado.
 *
 * Componente CONTROLADO (`value`/`onChange`, valores como texto): não grava, não recalcula e nunca
 * cria plano. O Suporte (papel, gramatura e preço por kg, que formam o custo) é o seletor de papel
 * já existente, passado em `suporte`; o botão NC (Suporte não cadastrado) aparece ao lado quando
 * `onSuporteNcCriado` é informado.
 *
 * Botões do Processo (a spec não define o efeito; comportamento adotado):
 * - Pré: aplica o processo padrão do cadastro do produto (`processoPre`); fica desabilitado sem padrão.
 * - Cadeado: trava/destrava o campo Processo contra edição acidental (só visual, não grava).
 */

import { useEffect, useState, type ReactNode } from 'react'
import { ActionIcon, Anchor, Autocomplete, Button, Group, SimpleGrid, Stack, Switch, Text, TextInput, Tooltip } from '@mantine/core'
import { IconLock, IconLockOpen, IconPrinter } from '@tabler/icons-react'
import CartaoSecao from './CartaoSecao'

import type { LayoutItem } from '../../../_layout/resolver-layout-item'
import { useCoberturasTinta, useProcessosImpressao } from '../../../_hooks/useOpcoesPlanoUnico'
import BotaoPropriedades from './BotaoPropriedades'
import BotaoTintas from './BotaoTintas'
import PreImpressaoModal from './PreImpressaoModal'
import type { PreImpressao } from './pre-impressao'
import type { CorGravada } from './tintas-item'
import BotaoSuporteNc from './BotaoSuporteNc'
import SeletorSuportePlano from '../_plano/SeletorSuportePlano'
import type { SuporteNcCriadoInfo } from './SuporteNcModal'
import {
  MAX_COBERTURA,
  MAX_FABRICANTE,
  MAX_PROCESSO,
  campoVisivel,
  lerFormatoCorteDigitado,
  lerMontagemDigitada,
  validarPlanoUnico,
  type LeituraDigitada,
  type ValorPlanoUnico,
} from './plano-unico-item'

export interface BlocoPlanoUnicoProps {
  value: ValorPlanoUnico
  onChange: (parcial: Partial<ValorPlanoUnico>) => void
  layout: Pick<LayoutItem, 'estrutura' | 'planoUnico'>
  /** Montagem calculada (somente leitura), ex.: `2x2`. */
  montagem?: string | null
  /** Formato de Corte calculado (somente leitura), ex.: `650 x 1225`. */
  formatoCorte?: string | null
  /** Montagem digitada pelo usuário (tem preferência sobre a calculada); null = volta ao cálculo. */
  onMontagemChange?: (valor: { linhas: number; colunas: number } | null) => void
  /** Formato de Corte digitado (mm, preferência sobre o calculado); null = volta ao cálculo. */
  onFormatoCorteChange?: (valor: { largura: number; altura: number } | null) => void
  /** Seletor de Suporte existente (papel + gramatura + preço), sem botão NC. */
  suporte?: ReactNode
  /** Processo padrão do cadastro do produto (botão Pré). */
  processoPre?: string | null
  /** Orçamento do item: habilita o botão "Propriedades/Preview". */
  orcamentoId?: string
  /** Suporte criado pelo botão NC; o pai o seleciona no formulário. Sem esta prop o botão não aparece. */
  onSuporteNcCriado?: (r: SuporteNcCriadoInfo) => void
  /** Tintas do item (janela "Tintas" ao lado da Cobertura). Sem `onTintas` o botão não aparece. */
  tintas?: ReadonlyArray<Partial<CorGravada>> | null
  onTintas?: (cores: CorGravada[]) => void
  /** Janela Pré-Impressão (botão Pré). Sem onPreImpressao o Pré só aplica o processo padrão. */
  preImpressao?: PreImpressao | null
  onPreImpressao?: (valor: PreImpressao) => void
  disabled?: boolean
}

export default function BlocoPlanoUnico({
  value,
  onChange,
  layout,
  montagem,
  formatoCorte,
  onMontagemChange,
  onFormatoCorteChange,
  suporte,
  processoPre,
  orcamentoId,
  onSuporteNcCriado,
  tintas,
  onTintas,
  preImpressao,
  onPreImpressao,
  disabled,
}: BlocoPlanoUnicoProps) {
  const [processoTravado, setProcessoTravado] = useState(false)
  const [preAberta, setPreAberta] = useState(false)
  const processos = useProcessosImpressao(layout.estrutura === 'PLANO_UNICO')
  const coberturas = useCoberturasTinta(layout.estrutura === 'PLANO_UNICO')

  if (layout.estrutura !== 'PLANO_UNICO') return null

  const mostra = (c: Parameters<typeof campoVisivel>[1]) => campoVisivel(layout, c)
  const { erros } = validarPlanoUnico(value, layout)
  const erroListas = processos.erro ?? coberturas.erro

  return (
    <CartaoSecao titulo="Impressão e Suporte" icone={<IconPrinter size={16} />} data-testid="bloco-plano-unico">
      <Stack gap="md">

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {mostra('cores') && (
            <TextInput
              label="Cores"
              placeholder="Ex.: 5x0"
              description="Frente x verso, de 0 a 12"
              inputMode="text"
              value={value.cores}
              onChange={(e) => onChange({ cores: e.currentTarget.value })}
              error={erros.cores}
              disabled={disabled}
            />
          )}

          {mostra('processoImpressao') && (
            <Group gap={6} align="flex-end" wrap="nowrap">
              <Autocomplete
                label="Processo de Impressão"
                placeholder="Ex.: Offset Plana"
                maxLength={MAX_PROCESSO}
                data={processos.nomes}
                limit={20}
                value={value.processoImpressao}
                onChange={(v) => onChange({ processoImpressao: v })}
                error={erros.processoImpressao}
                readOnly={processoTravado}
                disabled={disabled}
                style={{ flex: 1, minWidth: 0 }}
              />
              <Tooltip label={onPreImpressao ? 'Pré-Impressão: CTP, fotolito, contatos e montagem' : 'Aplicar o processo padrão do produto'}>
                <Button
                  variant="default"
                  size="sm"
                  disabled={onPreImpressao ? disabled : disabled || processoTravado || !processoPre}
                  onClick={() => {
                    if (onPreImpressao) setPreAberta(true)
                    else if (processoPre) onChange({ processoImpressao: processoPre })
                  }}
                >
                  Pré
                </Button>
              </Tooltip>
              <Tooltip label={processoTravado ? 'Destravar o processo' : 'Travar o processo'}>
                <ActionIcon
                  variant={processoTravado ? 'filled' : 'default'}
                  size={36}
                  aria-label={processoTravado ? 'Destravar processo' : 'Travar processo'}
                  aria-pressed={processoTravado}
                  disabled={disabled}
                  onClick={() => setProcessoTravado((v) => !v)}
                >
                  {processoTravado ? <IconLock size={16} /> : <IconLockOpen size={16} />}
                </ActionIcon>
              </Tooltip>
            </Group>
          )}

          {mostra('coberturaTinta') && (
            <Group gap={6} align="flex-end" wrap="nowrap">
              <Autocomplete
                label="Cobertura de Tinta"
                placeholder="Ex.: Definição Manual"
                maxLength={MAX_COBERTURA}
                data={coberturas.nomes}
                limit={20}
                value={value.coberturaTintaTexto}
                onChange={(v) => onChange({ coberturaTintaTexto: v })}
                error={erros.coberturaTintaTexto}
                disabled={disabled}
                style={{ flex: 1, minWidth: 0 }}
              />
              {onTintas && (
                <BotaoTintas
                  value={tintas}
                  onChange={onTintas}
                  disabled={disabled}
                />
              )}
            </Group>
          )}

          {mostra('fabricante') && (
            <TextInput
              label="Fabricante"
              placeholder="Fabricante"
              maxLength={MAX_FABRICANTE}
              value={value.fabricante}
              onChange={(e) => onChange({ fabricante: e.currentTarget.value })}
              error={erros.fabricante}
              disabled={disabled}
            />
          )}
        </SimpleGrid>

        {mostra('suporte') && suporte && (
          <Group gap={6} align="flex-end" wrap="nowrap" data-testid="bloco-plano-unico-suporte">
            <div style={{ flex: 1, minWidth: 0 }}>{suporte}</div>
            {onSuporteNcCriado && <BotaoSuporteNc onCriado={onSuporteNcCriado} disabled={disabled} />}
          </Group>
        )}

        {mostra('microondulado') && (
          <div data-testid="bloco-plano-unico-micro">
            <SeletorSuportePlano
              label="Microondulado"
              value={value.microSuporteId}
              nomeAtual={value.microSuporteNome || null}
              onChange={(id, nome) => onChange({ microSuporteId: id, microSuporteNome: nome ?? '', microondulado: !!id })}
              disabled={disabled}
            />
            <Text size="xs" c="dimmed" mt={4}>
              Suporte do microondulado acoplado (ex.: Micro Branco Bobina 242). Vazio = sem microondulado. No Editor do
              cálculo ele vira o plano "(M)".
            </Text>
          </div>
        )}

        <Group gap="xl">
          {mostra('fornecido') && (
            <Switch
              label="Fornecido"
              checked={value.fornecido}
              onChange={(e) => onChange({ fornecido: e.currentTarget.checked })}
              disabled={disabled}
            />
          )}
          {mostra('fibra') && (
            <Switch
              label="Fibra"
              checked={value.fibra}
              onChange={(e) => onChange({ fibra: e.currentTarget.checked })}
              disabled={disabled}
            />
          )}
        </Group>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {mostra('montagem') && (
            <CampoDigitavel
              label="Montagem"
              description="Calculada; digite para fixar (ex.: 13x1)"
              valor={montagem ?? ''}
              placeholder="—"
              ler={lerMontagemDigitada}
              onConfirmar={onMontagemChange}
              disabled={disabled}
              testId="plano-unico-montagem"
            />
          )}
          {mostra('formatoCorte') && (
            <CampoDigitavel
              label="Formato de Corte"
              description="Calculado, em mm; digite para fixar"
              valor={formatoCorte ?? ''}
              placeholder="—"
              ler={lerFormatoCorteDigitado}
              onConfirmar={onFormatoCorteChange}
              disabled={disabled}
              testId="plano-unico-formato-corte"
            />
          )}
          {mostra('ajusteCorteMicro') && (
            <Group gap="sm" align="flex-end" wrap="nowrap">
              <TextInput
                label="Ajuste Corte Micro (mm)"
                placeholder="0,00"
                description="De 0 a 100,00"
                inputMode="decimal"
                value={value.ajusteCorteMicro}
                onChange={(e) => onChange({ ajusteCorteMicro: e.currentTarget.value })}
                error={erros.ajusteCorteMicro}
                disabled={disabled}
                style={{ flex: 1, minWidth: 0 }}
              />
              {orcamentoId && <BotaoPropriedades orcamentoId={orcamentoId} />}
            </Group>
          )}
        </SimpleGrid>

        {erroListas && (
          <Group gap="xs">
            <Text size="xs" c="red">
              {erroListas}
            </Text>
            <Anchor
              size="xs"
              component="button"
              type="button"
              onClick={() => {
                if (processos.erro) processos.tentarNovamente()
                if (coberturas.erro) coberturas.tentarNovamente()
              }}
            >
              Tentar novamente
            </Anchor>
          </Group>
        )}
        {onPreImpressao && (
          <PreImpressaoModal
            opened={preAberta}
            onClose={() => setPreAberta(false)}
            value={preImpressao}
            onConfirmar={onPreImpressao}
            processoPadrao={processoTravado ? null : processoPre}
            onAplicarProcessoPadrao={(p) => onChange({ processoImpressao: p })}
            disabled={disabled}
          />
        )}
      </Stack>
    </CartaoSecao>
  )
}

/**
 * Campo calculado que o usuário pode sobrescrever (Montagem, Formato de Corte). Mostra o valor
 * vigente (o digitado, ou o do cálculo); a edição só é aplicada ao sair do campo ou com Enter.
 * Texto vazio devolve null (volta ao cálculo). Sem `onConfirmar` o campo fica só leitura.
 */
function CampoDigitavel<T>({
  label,
  description,
  valor,
  placeholder,
  ler,
  onConfirmar,
  disabled,
  testId,
}: {
  label: string
  description: string
  valor: string
  placeholder?: string
  ler: (texto: string) => LeituraDigitada<T>
  onConfirmar?: (valor: T | null) => void
  disabled?: boolean
  testId?: string
}) {
  const [texto, setTexto] = useState(valor)
  const [editando, setEditando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    if (!editando) setTexto(valor)
  }, [valor, editando])

  const confirmar = () => {
    setEditando(false)
    if (!onConfirmar || texto === valor) {
      setErro(null)
      return
    }
    const r = ler(texto)
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    setErro(null)
    onConfirmar(r.valor)
  }

  return (
    <TextInput
      label={label}
      description={onConfirmar ? description : 'Calculado'}
      value={texto}
      placeholder={placeholder}
      readOnly={!onConfirmar}
      disabled={disabled}
      error={erro}
      onFocus={() => setEditando(true)}
      onChange={(e) => {
        setTexto(e.currentTarget.value)
        if (erro) setErro(null)
      }}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur()
      }}
      data-testid={testId}
    />
  )
}
