import { useEffect, useState } from 'react'
import { Alert, Button, Divider, Input } from 'antd'

export default function ProductImageSettings() {
  const [configured, setConfigured] = useState(null)
  const [key, setKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!window.api?.getProductImageKeyStatus) return
    let active = true
    window.api
      .getProductImageKeyStatus()
      .then((status) => {
        if (active) setConfigured(status.configured)
      })
      .catch(() => {
        if (active) setError('Impossible de lire la configuration des images.')
      })
    return () => {
      active = false
    }
  }, [])

  if (!window.api?.saveProductImageKey) return null
  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await window.api.saveProductImageKey(key)
      setKey('')
      setConfigured(true)
    } catch {
      setError('Impossible d’enregistrer la clé dans le stockage sécurisé.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div>
      <Divider titlePlacement="start" style={{ padding: 2, margin: 0 }}>
        <span className="text-sm">Images articles</span>
      </Divider>

      <div className="space-y-3">
        <Alert
          type={configured ? 'success' : 'info'}
          showIcon
          style={{ padding: 2 }}
          title={
            configured
              ? 'Clé API images configurée'
              : 'Configurez la clé API pour afficher les images articles.'
          }
        />
        <Input.Password
          className="mt-2"
          autoComplete="new-password"
          size="small"
          aria-label="Clé API images"
          placeholder={configured ? 'Nouvelle clé API (facultatif)' : 'Clé API images'}
          value={key}
          onChange={(event) => setKey(event.target.value)}
          disabled={saving}
        />
        <Button
          className="mt-2"
          size="small"
          onClick={save}
          loading={saving}
          disabled={!key.trim()}
        >
          Enregistrer la clé
        </Button>
        {error && <Alert className="mt-2" type="error" title={error} />}
      </div>
    </div>
  )
}
