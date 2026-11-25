/* eslint react/prop-types: off -- React 19 no longer supports runtime propTypes. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Alert, Button, Divider, Empty, Select, Spin } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { api, getCompany } from '../utils/api'
import {
  formatSolvabiliteAmount,
  formatSolvabiliteDate,
  loadClientSolvabilite,
  resolveSolvabiliteRisk,
  solvabiliteError
} from '../utils/clientSolvabilite'
import DesktopWindow from './ui/DesktopWindow'

const initialState = {
  key: null,
  data: null,
  settings: null,
  loading: true,
  optionsLoading: true,
  error: null,
  optionsError: null
}

const normalizedCompany = () => String(getCompany()).trim().toLowerCase()

function subscribeCompany(listener) {
  const onStorage = (event) => {
    if (['company', 'user', 'authToken', null].includes(event.key)) listener()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', listener)
  window.addEventListener('company-changed', listener)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', listener)
    window.removeEventListener('company-changed', listener)
  }
}

function Row({ label, value, bold = false, isDate = false }) {
  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(100px,1fr)] text-[12px] leading-5">
      <span className="px-1.5 text-[#2f3a4a]">{label}</span>
      <span
        className={`border-l border-[#7c9cc4] px-1.5 text-right tabular-nums ${
          bold ? 'font-semibold text-[#1e3a8a]' : 'text-[#2f3a4a]'
        }`}
      >
        {isDate ? formatSolvabiliteDate(value) : formatSolvabiliteAmount(value)}
      </span>
    </div>
  )
}

function Group({ children }) {
  return <div className="overflow-hidden rounded border border-[#7c9cc4] bg-white">{children}</div>
}

export default function SolvabiliteCient({ open, onClose, clientCode }) {
  const company = useSyncExternalStore(subscribeCompany, normalizedCompany, normalizedCompany)
  const code = String(clientCode ?? '').trim()
  const key = `${company}:${code}`
  const [state, setState] = useState(initialState)
  const activeRequest = useRef(null)
  const view = state.key === key ? state : initialState
  const { data, settings, loading, optionsLoading, error, optionsError } = view

  const load = useCallback(
    (refresh = false) => {
      if (!open || !code) return
      activeRequest.current?.abort()
      const controller = new AbortController()
      activeRequest.current = controller
      const isCurrent = () =>
        activeRequest.current === controller && normalizedCompany() === company
      const publish = (patch) => {
        if (controller.signal.aborted || !isCurrent()) return
        setState((previous) => ({
          ...(previous.key === key ? previous : initialState),
          key,
          ...patch
        }))
      }
      void loadClientSolvabilite(api, code, {
        signal: controller.signal,
        refresh,
        isCurrent,
        onOptions: (result) =>
          publish({ settings: result, optionsLoading: false, optionsError: null }),
        onData: (result) => publish({ data: result, loading: false, error: null }),
        onOptionsError: (failure) =>
          publish({ optionsError: solvabiliteError(failure), optionsLoading: false }),
        onError: (failure) => publish({ error: solvabiliteError(failure), loading: false })
      })
    },
    [open, code, company, key]
  )

  useEffect(() => {
    load()
    return () => activeRequest.current?.abort()
  }, [load])

  const refresh = () => {
    setState((previous) => ({
      ...(previous.key === key ? previous : initialState),
      key,
      loading: true,
      optionsLoading: true,
      error: null,
      optionsError: null
    }))
    load(true)
  }

  const risk = resolveSolvabiliteRisk(data, settings)
  const calculationDate = formatSolvabiliteDate(data?.dateCalcul, '/')

  return (
    <DesktopWindow
      open={open}
      onClose={onClose}
      width={460}
      title={code ? `Solvabilité : ${code}${company ? ` — ${company}` : ''}` : 'Solvabilité'}
    >
      <div className="space-y-3 p-3">
        {!code ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sélectionnez un client." />
        ) : (
          <>
            <section aria-label="Informations sur le code risque">
              <Divider titlePlacement="start" style={{ padding: 0, margin: 0 }}>
                <span className="text-[#1e3a8a] text-[14px]"> Informations sur le code risque</span>
              </Divider>
              <div className="mb-2 grid grid-cols-[140px_1fr] items-center gap-2">
                <label htmlFor="solvabilite-code-risque" className="text-right text-[12px]">
                  Code risque
                </label>
                <Select
                  id="solvabilite-code-risque"
                  aria-label="Code risque"
                  className="w-full min-w-0"
                  size="small"
                  disabled
                  loading={optionsLoading && !risk.ready}
                  placeholder={risk.ready ? 'Aucun code risque' : 'Chargement…'}
                  value={risk.code}
                  options={risk.options}
                />
              </div>
              <div className="grid grid-cols-[140px_1fr] items-center gap-2 py-3">
                <span className="text-right text-[12px]">Action</span>
                <span className="text-[12px]">
                  {risk.action || (risk.ready ? '—' : 'Chargement…')}
                </span>
              </div>
              {optionsError && !data && (
                <Alert className="mt-2" type="warning" showIcon title={optionsError} />
              )}
            </section>

            <section aria-busy={loading} aria-label="Calcul de l'encours">
              <div className="flex items-center justify-between">
                <Divider titlePlacement="start" style={{ padding: 0, margin: 0 }}>
                  <span className="text-[14px] text-[#1e3a8a]">Calcul de l&apos;encours</span>
                </Divider>
              </div>
              {error && (
                <Alert
                  className="mb-2"
                  type="error"
                  showIcon
                  title={error}
                  action={
                    <Button size="small" onClick={refresh}>
                      Réessayer
                    </Button>
                  }
                />
              )}
              <div className="flex flex-col gap-2">
                <Group>
                  <Row
                    label="Encours autorisé"
                    value={data?.encoursAutorise ?? settings?.encoursAutorise}
                  />
                  <Row
                    label={
                      calculationDate ? `Solde comptable au ${calculationDate}` : 'Solde comptable'
                    }
                    value={data?.soldeComptable}
                  />
                  <Row label="Dont solde échu à 30 jours" value={data?.soldeEchu30Jours} />
                  <Row label="Dont solde échu à 60 jours" value={data?.soldeEchu60Jours} />
                  <Row label="Dont solde échu à 90 jours" value={data?.soldeEchu90Jours} />
                  <Row label="Dont solde non échu" value={data?.soldeNonEchu} />
                </Group>
                <Group>
                  <Row label="Dépassement" bold value={data?.depassement} />
                </Group>
                <Group>
                  <Row label="Portefeuille BL & FA" value={data?.portefeuilleBLFA} />
                  <Row label="Portefeuille règlements" value={data?.portefeuilleReglements} />
                </Group>
                <Group>
                  <Row label="Dépassement" bold value={data?.depassement2} />
                </Group>
                <Group>
                  <Row
                    label="Assurance crédit"
                    value={data?.assuranceCredit ?? settings?.assuranceCredit}
                  />
                </Group>
                <Group>
                  <Row label="Risque réel" bold value={data?.risqueReel} />
                </Group>
                <Group>
                  <Row label="Portefeuille BC & PL" value={data?.portefeuilleBCPL} />
                </Group>
                <Group>
                  <Row label="Date dernière facture" isDate value={data?.derniereFacture} />
                  <Row label="Date dernier règlement" isDate value={data?.dernierReglement} />
                </Group>
              </div>
            </section>
          </>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-gray-200 pt-3">
          <Button
            size="small"
            icon={<ReloadOutlined />}
            disabled={!code}
            loading={Boolean(code) && loading}
            onClick={refresh}
          >
            Actualiser
          </Button>
          <Button size="small" type="primary" onClick={onClose}>
            OK
          </Button>
          <Button size="small" onClick={onClose}>
            Annuler
          </Button>
        </div>
      </div>
    </DesktopWindow>
  )
}
