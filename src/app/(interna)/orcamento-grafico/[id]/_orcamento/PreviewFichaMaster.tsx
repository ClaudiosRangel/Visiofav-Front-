'use client'

/**
 * PreviewFichaMaster — botão "Preview" + Drawer SOMENTE LEITURA com a ficha master do produto do
 * orçamento: imagem de corte, arte aprovada mais recente e dados gráficos (cartão, gramatura,
 * nº de cores, cores, acabamentos, matriz), com a origem da ficha.
 *
 * É por orçamento (não depende da linha selecionada no grid) e não tem upload, edição, gravação,
 * recálculo nem chamada ao motor. Lê pelo hook `useFichaMaster(id, aberto)`, que só consulta com o
 * drawer aberto. Reutiliza `editor/PainelPreview` para desenhar as imagens.
 */

import { useState } from 'react'
import { Alert, Badge, Button, Divider, Drawer, FileButton, Group, Loader, Paper, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'
import { IconAlertCircle, IconPhoto, IconTrash, IconUpload } from '@tabler/icons-react'

import PainelPreview from '../editor/PainelPreview'
import { origemDaArte, useFichaMaster } from '../_hooks/useFichaMaster'
import type { FichaMasterDTO, OrigemFichaMaster } from '../_hooks/hierarquia.types'

export interface PreviewFichaMasterProps {
  orcamentoId: string
  /** Abre o drawer já na montagem (útil em testes). */
  abertoInicialmente?: boolean
  /** Rótulo do botão (padrão "Preview"; a tela do item usa "Propriedades/Preview"). */
  rotuloBotao?: string
  /** Tamanho do botão (padrão do Mantine). */
  tamanhoBotao?: 'xs' | 'sm' | 'md'
  /** Controle externo (ex.: item de menu). Com `aberto` definido, o botão próprio não aparece. */
  aberto?: boolean
  onFechar?: () => void
}

const ROTULO_ORIGEM: Record<OrigemFichaMaster, string> = {
  PRODUTO: 'Ficha do produto',
  RASCUNHO: 'Rascunho da pré-impressão',
  ORCAMENTO: 'Imagem gravada no orçamento',
  VAZIO: 'Sem ficha',
}

function semConteudo(f: FichaMasterDTO): boolean {
  return (
    f.origem === 'VAZIO' ||
    (!f.imagemFaca && !f.arte && !f.arteUrl && !f.cartao && !f.gramatura && f.numCores == null &&
      !f.coresDescricao && !f.acabamentos && !f.matriz)
  )
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string | number | null | undefined }) {
  const texto = valor === null || valor === undefined || valor === '' ? '—' : String(valor)
  return (
    <Group justify="space-between" align="flex-start" wrap="nowrap" gap="md">
      <Text size="sm" c="dimmed">{rotulo}</Text>
      <Text size="sm" ta="right">{texto}</Text>
    </Group>
  )
}

/**
 * Imagem da faca: o Orçamento pode inserir, trocar ou retirar (a Pré-impressão também pode, pelo pedido).
 * Grava no orçamento e no pedido, para as duas telas verem a mesma imagem. Quando a ficha do produto já tem
 * a faca definitiva, ela prevalece e a troca é feita na ficha do produto.
 */
function ControleFaca({
  orcamentoId, temFaca, bloqueadoPorProduto, onAlterado,
}: { orcamentoId: string; temFaca: boolean; bloqueadoPorProduto: boolean; onAlterado: () => void }) {
  const [enviando, setEnviando] = useState(false)
  async function gravar(valor: string | null) {
    setEnviando(true)
    try {
      await api.patch(`/orcamento-grafico/${orcamentoId}/imagem-faca`, { imagemFaca: valor })
      notifications.show({ color: 'green', message: valor ? 'Imagem da faca salva.' : 'Imagem da faca retirada.' })
      onAlterado()
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string } } }).response?.data?.message
      notifications.show({ color: 'red', message: m || 'Não foi possível salvar a imagem da faca.' })
    } finally {
      setEnviando(false)
    }
  }
  function aoEscolher(arquivo: File | null) {
    if (!arquivo) return
    if (!arquivo.type.startsWith('image/')) {
      notifications.show({ color: 'red', message: 'Escolha um arquivo de imagem (PNG, JPG ou WEBP).' })
      return
    }
    if (arquivo.size > 7 * 1024 * 1024) {
      notifications.show({ color: 'red', message: 'A imagem passa de 7 MB. Reduza o arquivo e tente de novo.' })
      return
    }
    const leitor = new FileReader()
    leitor.onload = () => { void gravar(String(leitor.result)) }
    leitor.readAsDataURL(arquivo)
  }
  return (
    <Paper withBorder p="md" radius="md" mt="md">
      <Stack gap="xs">
        <Text fw={600}>Imagem da faca</Text>
        {bloqueadoPorProduto ? (
          <Text size="sm" c="dimmed">Esta faca vem da ficha do produto. Para trocar, altere a ficha do produto.</Text>
        ) : (
          <Group gap="xs">
            <FileButton onChange={aoEscolher} accept="image/png,image/jpeg,image/webp">
              {(props) => (
                <Button {...props} variant="light" leftSection={<IconUpload size={16} />} loading={enviando}>
                  {temFaca ? 'Trocar imagem' : 'Inserir imagem'}
                </Button>
              )}
            </FileButton>
            {temFaca && (
              <Button variant="subtle" color="red" leftSection={<IconTrash size={16} />} disabled={enviando} onClick={() => void gravar(null)}>
                Retirar
              </Button>
            )}
          </Group>
        )}
      </Stack>
    </Paper>
  )
}
export default function PreviewFichaMaster({
  orcamentoId,
  abertoInicialmente = false,
  rotuloBotao = 'Preview',
  tamanhoBotao,
  aberto: abertoExterno,
  onFechar,
}: PreviewFichaMasterProps) {
  const [abertoInterno, setAbertoInterno] = useState(abertoInicialmente)
  const controlado = abertoExterno !== undefined
  const aberto = controlado ? abertoExterno : abertoInterno
  const setAberto = (v: boolean) => { if (controlado) { if (!v) onFechar?.() } else setAbertoInterno(v) }
  const { dados, carregando, erro, recarregar } = useFichaMaster(orcamentoId, aberto)

  let corpo
  if (erro) {
    corpo = (
      <Alert color="red" variant="light" icon={<IconAlertCircle size={16} />} title="Não foi possível carregar a ficha master">
        <Group justify="space-between" wrap="nowrap">
          <Text size="sm">{erro}</Text>
          <Button size="xs" variant="default" onClick={recarregar}>Tentar novamente</Button>
        </Group>
      </Alert>
    )
  } else if (!dados) {
    corpo = (
      <Group gap="xs" py="md">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">{carregando ? 'Carregando ficha master…' : 'Aguardando ficha master.'}</Text>
      </Group>
    )
  } else if (semConteudo(dados)) {
    corpo = (
      <Paper withBorder p="lg" radius="md">
        <Text size="sm" ta="center" c="dimmed">
          Este produto ainda não tem ficha master nem arte. Elas são cadastradas pela Pré-Impressão.
        </Text>
      </Paper>
    )
  } else {
    corpo = (
      <Stack gap="md">
        <Group gap="xs">
          <Text size="sm" c="dimmed">Origem:</Text>
          <Badge variant="light">{ROTULO_ORIGEM[dados.origem] ?? dados.origem}</Badge>
        </Group>

        <PainelPreview imagemFaca={dados.imagemFaca} arte={origemDaArte(dados)} />

        <Paper withBorder p="md" radius="md">
          <Stack gap="xs">
            <Text fw={600}>Dados gráficos</Text>
            <Divider />
            <Linha rotulo="Cartão" valor={dados.cartao} />
            <Linha rotulo="Gramatura" valor={dados.gramatura} />
            <Linha rotulo="Nº de cores" valor={dados.numCores} />
            <Linha rotulo="Cores" valor={dados.coresDescricao} />
            <Linha rotulo="Acabamentos" valor={dados.acabamentos} />
            <Linha rotulo="Matriz" valor={dados.matriz} />
          </Stack>
        </Paper>
      </Stack>
    )
  }

  return (
    <>
      {!controlado && (
        <Button variant="default" size={tamanhoBotao} leftSection={<IconPhoto size={16} />} onClick={() => setAberto(true)}>
          {rotuloBotao}
        </Button>
      )}
      <Drawer
        opened={aberto}
        onClose={() => setAberto(false)}
        position="right"
        size="lg"
        title="Ficha master do produto"
        closeButtonProps={{ 'aria-label': 'Fechar' }}
      >
        {corpo}
        {dados && (
          <ControleFaca
            orcamentoId={orcamentoId}
            temFaca={!!dados.imagemFaca}
            bloqueadoPorProduto={dados.origem === 'PRODUTO'}
            onAlterado={recarregar}
          />
        )}
      </Drawer>
    </>
  )
}
