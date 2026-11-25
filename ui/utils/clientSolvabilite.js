const amountFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

export function formatSolvabiliteAmount(value) {
  if (value == null || (typeof value === 'string' && value.trim() === '')) return '—'
  if (typeof value !== 'number' && typeof value !== 'string') return '—'
  const number = Number(value)
  return Number.isFinite(number) ? amountFormatter.format(number) : '—'
}

export function formatSolvabiliteDate(value, separator = '') {
  if (typeof value !== 'string') return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(value)
  if (!match) return ''
  const [, year, month, day] = match
  const datePart = `${year}-${month}-${day}`
  if (['0001-01-01', '1753-01-01', '1899-12-30'].includes(datePart)) return ''
  const date = new Date(`${datePart}T12:00:00Z`)
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() + 1 !== Number(month) ||
    date.getUTCDate() !== Number(day)
  ) {
    return ''
  }
  return [day, month, year.slice(-2)].join(separator)
}

export function solvabiliteError(error) {
  if (error?.code === 'MISSING_COMPANY') return error.message
  if (error?.response?.data?.message) return error.response.data.message
  if (error?.response?.status === 401) return 'Votre session a expiré. Veuillez vous reconnecter.'
  if (error?.code === 'ECONNABORTED') return 'Le calcul prend trop de temps. Veuillez réessayer.'
  return 'Impossible de charger la solvabilité.'
}

export function resolveSolvabiliteRisk(data, settings) {
  const source = data || settings
  const ready = Boolean(data || (settings && 'codeRisqueCode' in settings))
  const choices = data?.codesRisque ?? settings?.codesRisque ?? []
  const code =
    source?.codeRisqueCode ?? choices.find((item) => item.intitule === source?.codeRisque)?.code
  const selected = choices.find((item) => item.code === code)
  const label = source?.codeRisque || selected?.intitule
  const actionLabels = {
    RisqueTypeLivrer: 'Livrer',
    RisqueTypeSurveiller: 'Surveiller',
    RisqueTypeBloquer: 'Bloquer'
  }
  const action =
    source?.codeRisqueActionLibelle ||
    actionLabels[source?.codeRisqueAction] ||
    selected?.actionLibelle ||
    ''
  const options = choices.map((item) => ({
    value: item.code,
    label: item.code === code && label ? label : item.intitule
  }))
  if (code != null && !options.some((item) => item.value === code)) {
    options.push({ value: code, label: label || `Code ${code}` })
  }
  return { code, action, options, ready }
}

export function loadClientSolvabilite(
  http,
  clientCode,
  {
    signal,
    refresh = false,
    isCurrent = () => true,
    onOptions,
    onData,
    onOptionsError,
    onError
  } = {}
) {
  const code = String(clientCode ?? '').trim()
  if (!code) throw new Error('Code client obligatoire.')
  const url = `/clients/${encodeURIComponent(code)}/solvabilite`
  const canPublish = () => !signal?.aborted && isCurrent()
  const read = async (path, config, success, failure) => {
    try {
      const response = await http.get(path, { ...config, signal })
      const payload = response.data?.data ?? response.data
      const valid = path.endsWith('/options')
        ? Array.isArray(payload?.codesRisque)
        : typeof payload?.clientCode === 'string'
      if (!valid) throw new Error('Réponse de solvabilité invalide.')
      if (canPublish()) success?.(payload)
    } catch (error) {
      const canceled = error?.code === 'ERR_CANCELED' || error?.name === 'AbortError'
      if (canPublish() && !canceled) failure?.(error)
    }
  }
  // Shared Axios owns authentication and X-Company. Start the fast settings
  // request independently so it never waits behind the native financial call.
  return Promise.all([
    read(`${url}/options`, { timeout: 15000 }, onOptions, onOptionsError),
    read(
      url,
      { timeout: 120000, ...(refresh ? { params: { refresh: true } } : {}) },
      onData,
      onError
    )
  ])
}
