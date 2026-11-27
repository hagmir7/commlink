/* eslint-disable react/prop-types */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  Form,
  Input,
  Radio,
  Select,
  Spin,
  Tooltip,
  message
} from 'antd'
import { useNavigate } from 'react-router-dom'
import { getCompany } from '../utils/api'
import {
  acceptPurchasePreparation,
  getTransferTargets,
  parseTransferResult,
  transformDocument,
  transformIntoExisting,
  transformPurchaseLines
} from '../api/transformApi'
import {
  canTransferPurchaseTarget,
  canTransferPurchaseToExisting,
  purchaseTransferChoices,
  purchaseTransferParameters,
  purchaseTransferPayload,
  purchaseTransferTargets,
  purchaseTransferWarnings,
  PURCHASE_TRANSFER_STATUS_NAMES
} from '../utils/purchaseTransfer'
import { PURCHASE_DOCUMENT_TYPES } from '../constants/documentTypes'
import { getPurchaseStatusOptions } from '../constants/purchaseStatuses'

const PREPARATION = 'DocumentTypeAchatCommande'
const errorText = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.detail ||
  error?.response?.data?.title ||
  error?.message ||
  'La transformation a échoué.'

function subscribeCompany(listener) {
  window.addEventListener('company-changed', listener)
  window.addEventListener('storage', listener)
  window.addEventListener('focus', listener)
  return () => {
    window.removeEventListener('company-changed', listener)
    window.removeEventListener('storage', listener)
    window.removeEventListener('focus', listener)
  }
}

function PurchaseTransferForm({
  currentDocumentType,
  sourceDoc,
  setOpen,
  lignes = [],
  onTransferred,
  onSourceUpdated,
  navigateOnSuccess = true
}) {
  const navigate = useNavigate()
  const [state, setState] = useState({ loading: true, entries: [], error: null })
  const [targetCode, setTargetCode] = useState(null)
  const [mode, setMode] = useState('new')
  const [destinationPiece, setDestinationPiece] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(null)
  const [accepted, setAccepted] = useState(false)
  const [destinationStatut, setDestinationStatut] = useState(undefined)
  const [destinationDate, setDestinationDate] = useState(null)
  const [openDocument, setOpenDocument] = useState(navigateOnSuccess && !lignes.length)
  const mutation = useRef(null)
  const piece = sourceDoc?.piece
  const hasLines = lignes.length > 0
  const selected = state.entries.find(
    (entry) =>
      entry.target === targetCode && canTransferPurchaseTarget(entry, hasLines, currentDocumentType)
  )
  const choices = purchaseTransferChoices(currentDocumentType, state.entries, hasLines)
  const destinationType = PURCHASE_DOCUMENT_TYPES.find((type) => type.type === selected?.value)
  const statusOptions = getPurchaseStatusOptions(destinationType?.value).map((option) => ({
    label: option.label,
    value: PURCHASE_TRANSFER_STATUS_NAMES[option.value]
  }))
  const canUseExisting = canTransferPurchaseToExisting(currentDocumentType, selected, hasLines)
  const isAccepted =
    accepted ||
    Number(sourceDoc?.statut) === 2 ||
    sourceDoc?.statut === 'DocumentStatutTypeAPrepare'

  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      try {
        if (!piece) throw new Error('Document source introuvable.')
        const data = await getTransferTargets(currentDocumentType, piece, controller.signal)
        if (controller.signal.aborted) return
        const entries = purchaseTransferTargets(data, currentDocumentType)
        setState({ loading: false, entries, error: null })
        setTargetCode((current) =>
          entries.some(
            (entry) =>
              entry.target === current &&
              canTransferPurchaseTarget(entry, hasLines, currentDocumentType)
          )
            ? current
            : (entries.find((entry) =>
                canTransferPurchaseTarget(entry, hasLines, currentDocumentType)
              )?.target ?? null)
        )
        setMode('new')
        setDestinationPiece('')
      } catch (error) {
        if (!controller.signal.aborted) {
          setState({ loading: false, entries: [], error: errorText(error) })
        }
      }
    }
    load()
    return () => controller.abort()
  }, [currentDocumentType, piece, reload, hasLines])

  useEffect(() => () => mutation.current?.abort(), [])

  const refreshTargets = () => {
    setState({ loading: true, entries: [], error: null })
    setReload((value) => value + 1)
  }

  const acceptPreparation = async () => {
    if (mutation.current || !piece || currentDocumentType !== PREPARATION) return
    const controller = new AbortController()
    mutation.current = controller
    setBusy('accept')
    try {
      const { data } = await acceptPurchasePreparation(piece, controller.signal)
      if (controller.signal.aborted) return
      if (data?.success === false) {
        message.error(data.message || 'La préparation n’a pas été acceptée.')
        return
      }
      setAccepted(true)
      message.success('Préparation acceptée.')
      refreshTargets()
      try {
        await onSourceUpdated?.()
      } catch {
        if (!controller.signal.aborted) {
          message.warning('Préparation acceptée, mais actualisation impossible.')
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) message.error(errorText(error))
    } finally {
      if (!controller.signal.aborted) {
        mutation.current = null
        setBusy(null)
      }
    }
  }

  const transfer = async () => {
    if (
      mutation.current ||
      !canTransferPurchaseTarget(selected, hasLines, currentDocumentType) ||
      !piece ||
      state.loading ||
      state.error
    )
      return
    let payload
    let parameters
    try {
      parameters = purchaseTransferParameters({
        statut: destinationStatut,
        date: destinationDate?.format('YYYY-MM-DD')
      })
      payload = purchaseTransferPayload(selected.target, lignes, parameters)
      if (
        mode === 'existing' &&
        (!canTransferPurchaseToExisting(currentDocumentType, selected, hasLines) ||
          !destinationPiece.trim())
      ) {
        throw new Error('Indiquez le numéro d’un document de destination compatible.')
      }
    } catch (error) {
      message.error(errorText(error))
      return
    }

    const controller = new AbortController()
    mutation.current = controller
    setBusy('transfer')
    try {
      const { data } =
        mode === 'existing'
          ? await transformIntoExisting(
              currentDocumentType,
              piece,
              selected.target,
              selected.value,
              destinationPiece.trim(),
              controller.signal
            )
          : hasLines
            ? await transformPurchaseLines(
                currentDocumentType,
                piece,
                payload,
                parameters,
                controller.signal
              )
            : await transformDocument(
                currentDocumentType,
                piece,
                selected.target,
                payload,
                controller.signal
              )
      if (controller.signal.aborted) return
      const result = parseTransferResult(data)
      if (!result.success) {
        message.error(result.message || 'La transformation a échoué.')
        return
      }
      const warnings = purchaseTransferWarnings(data)
      if (warnings.length) message.warning(warnings.join('\n'), 10)
      if (result.nonTransferred.length) {
        message.warning(
          `${result.nonTransferred.length} article(s) non transféré(s). Le document source est actualisé.`
        )
        onTransferred?.()
        setOpen(false)
        return
      }
      if (hasLines) {
        message.success(`${lignes.length} ligne(s) transférée(s).`)
        onTransferred?.()
        setOpen(false)
        return
      }
      const generatedPiece = result.piece || (mode === 'existing' ? destinationPiece.trim() : null)
      if (!generatedPiece) {
        message.error(
          'Transfert terminé sans numéro de destination. Actualisez la liste des documents avant de réessayer.'
        )
        onTransferred?.(piece)
        if (navigateOnSuccess) navigate('/documents-achat', { replace: true })
        setOpen(false)
        return
      }
      message.success(`Document ${generatedPiece} enregistré.`)
      // A fully transferred source may no longer exist: do not refetch it.
      onTransferred?.(piece)
      if (navigateOnSuccess && openDocument) {
        navigate(
          `/documents/${encodeURIComponent(generatedPiece)}?documentType=${encodeURIComponent(selected.value)}`,
          { replace: true }
        )
      } else if (openDocument) {
        const url = `/documents/${encodeURIComponent(generatedPiece)}?documentType=${encodeURIComponent(selected.value)}`
        if (window.api?.openShow) {
          try {
            await window.api.openShow({ url, width: 1400, height: 800 })
          } catch {
            message.warning(`Document ${generatedPiece} créé, mais ouverture impossible.`)
          }
        } else navigate(`/layout${url}`)
      } else if (navigateOnSuccess) {
        navigate('/documents-achat', { replace: true })
      }
      setOpen(false)
    } catch (error) {
      if (!controller.signal.aborted) message.error(errorText(error))
    } finally {
      if (!controller.signal.aborted) {
        mutation.current = null
        setBusy(null)
      }
    }
  }

  return (
    <div className="flex max-h-[65vh] flex-col text-xs [&_.ant-radio-label]:text-xs! [&_.ant-checkbox-label]:text-xs! [&_.ant-form-item-label>label]:text-xs!">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {currentDocumentType === PREPARATION && !isAccepted && (
          <Alert
            type="info"
            showIcon
            title="La préparation doit être acceptée avant son transfert."
            action={
              <Button
                size="small"
                loading={busy === 'accept'}
                disabled={!!busy}
                onClick={acceptPreparation}
              >
                Accepter la préparation
              </Button>
            }
          />
        )}
        {state.loading ? (
          <div className="py-6 text-center">
            <Spin />
          </div>
        ) : state.error ? (
          <Alert
            type="error"
            showIcon
            title={state.error}
            action={
              <Button size="small" onClick={refreshTargets} disabled={!!busy}>
                Réessayer
              </Button>
            }
          />
        ) : (
          <>
            <fieldset className="border border-gray-200 p-2">
              <legend className="px-1 text-xs text-gray-700">
                Indiquer vers quel type transformer ce(s) document(s) :
              </legend>
              <Radio.Group
                value={targetCode}
                disabled={!!busy}
                className="flex! flex-col gap-0.5"
                onChange={(event) => {
                  setTargetCode(event.target.value)
                  setMode('new')
                  setDestinationPiece('')
                  setDestinationStatut(undefined)
                  setDestinationDate(null)
                }}
              >
                {choices.map((entry) => (
                  <Tooltip key={entry.key} title={entry.unavailableReason}>
                    <span>
                      <Radio value={entry.target || entry.key} disabled={!entry.available}>
                        {entry.label}
                      </Radio>
                    </span>
                  </Tooltip>
                ))}
              </Radio.Group>
              {!state.entries.some((entry) =>
                canTransferPurchaseTarget(entry, hasLines, currentDocumentType)
              ) && (
                <p className="mt-2! text-xs text-gray-500">
                  Aucune de ces transformations n’est disponible dans l’intégration Sage actuelle.
                </p>
              )}
            </fieldset>
            <fieldset className="mt-3! border-t border-gray-300 pt-2">
              <legend className="pr-2 text-[13px] text-gray-700">
                Paramètres du nouveau document
              </legend>
              <Form
                layout="horizontal"
                size="small"
                colon={false}
                labelCol={{ flex: '95px' }}
                wrapperCol={{ flex: 1 }}
                className="[&_.ant-form-item]:mb-1.5!"
              >
                <Form.Item label="Statut">
                  <Select
                    className="w-full"
                    allowClear
                    placeholder="Par défaut Sage"
                    value={destinationStatut}
                    options={statusOptions}
                    disabled={!!busy || !selected || mode === 'existing'}
                    onChange={setDestinationStatut}
                  />
                </Form.Item>
                <Form.Item label="Souche">
                  <Input disabled value="Attribuée par Sage" />
                </Form.Item>
                <Form.Item label="N° de pièce">
                  <Input readOnly disabled placeholder="Attribué par Sage" />
                </Form.Item>
                <Form.Item label="Date">
                  <DatePicker
                    className="w-full"
                    format="DDMMYY"
                    placeholder="Par défaut Sage"
                    value={destinationDate}
                    onChange={setDestinationDate}
                    disabled={!!busy || !selected || mode === 'existing'}
                  />
                </Form.Item>
                {canUseExisting && (
                  <Form.Item label="Destination">
                    <Radio.Group
                      value={mode}
                      disabled={!!busy}
                      onChange={(event) => setMode(event.target.value)}
                      options={[
                        { value: 'new', label: 'Nouveau document' },
                        { value: 'existing', label: 'Document existant' }
                      ]}
                    />
                  </Form.Item>
                )}
                {mode === 'existing' && canUseExisting && (
                  <Form.Item
                    label="N° destination"
                    extra="Le document doit appartenir à la même société et au même fournisseur, et correspondre au type cible."
                  >
                    <Input
                      value={destinationPiece}
                      disabled={!!busy}
                      onChange={(event) => setDestinationPiece(event.target.value)}
                    />
                  </Form.Item>
                )}
              </Form>
            </fieldset>
            <fieldset className="mt-3! space-y-1 border-t border-gray-300 pt-2">
              <legend className="pr-2 text-[13px] text-gray-700">Options de transformation</legend>
              <Tooltip title="Ces options ne sont pas prises en charge par l’API actuelle.">
                <div>
                  <div className="mb-1! flex items-center gap-2 text-xs">
                    <span>Mise à jour des cours</span>
                    <Select
                      size="small"
                      className="min-w-32 flex-1"
                      disabled
                      value="none"
                      options={[{ value: 'none', label: 'Aucune' }]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Checkbox disabled>Conserver la demande d’achat d’origine</Checkbox>
                    <Checkbox disabled>Regrouper les lignes de préparation de commande</Checkbox>
                    <Checkbox disabled>Mettre à jour les taux de taxes</Checkbox>
                    <Checkbox disabled>Appliquer les barèmes</Checkbox>
                  </div>
                </div>
              </Tooltip>
            </fieldset>
            <div className="mt-3! flex flex-col gap-1 border-t border-gray-300 pt-2">
              <Tooltip title="L’impression est disponible depuis le document généré.">
                <span>
                  <Checkbox disabled>Imprimer le document</Checkbox>
                </span>
              </Tooltip>
              <Checkbox
                checked={openDocument}
                disabled={!!busy || hasLines || !selected}
                onChange={(event) => setOpenDocument(event.target.checked)}
              >
                Ouvrir le document
              </Checkbox>
            </div>
            <p className="mt-2! text-xs text-gray-500">
              {hasLines
                ? `${lignes.length} ligne(s) sélectionnée(s).`
                : 'Le document entier sera transféré.'}{' '}
              Sage valide les conditions du transfert. Les paramètres laissés vides conservent ses
              valeurs par défaut.
            </p>
          </>
        )}
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-gray-300 bg-gradient-to-t from-white to-gray-100 p-2">
        <Button size="small" disabled={!!busy} onClick={() => setOpen(false)}>
          Annuler
        </Button>
        <Button
          size="small"
          type="primary"
          loading={busy === 'transfer'}
          onClick={transfer}
          disabled={
            !!busy ||
            state.loading ||
            !!state.error ||
            !selected ||
            (mode === 'existing' && (!canUseExisting || !destinationPiece.trim()))
          }
        >
          OK
        </Button>
      </div>
    </div>
  )
}

export default function PurchaseTransfer(props) {
  const company = useSyncExternalStore(subscribeCompany, getCompany, () => null)
  return (
    <PurchaseTransferForm
      key={JSON.stringify([company, props.currentDocumentType, props.sourceDoc?.piece])}
      {...props}
    />
  )
}
