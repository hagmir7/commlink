const overlaySelector =
  '[role="dialog"], [aria-modal="true"], .ant-select-dropdown, .ant-dropdown, .ant-picker-dropdown, .ant-popover'

export function listenForHomeEscape({ pathname, navigate, target = window, root = document }) {
  // Editors and native detail windows keep their own close/save behavior.
  if (!['/documents-vente', '/documents-achat'].includes(pathname)) return

  const onKeyDown = (event) => {
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return
    }

    const overlayOpen = Array.from(root.querySelectorAll(overlaySelector)).some(
      (element) =>
        element.getClientRects().length > 0 &&
        target.getComputedStyle(element).visibility !== 'hidden'
    )
    if (overlayOpen) return

    event.preventDefault()
    navigate('/')
  }

  target.addEventListener('keydown', onKeyDown)
  return () => target.removeEventListener('keydown', onKeyDown)
}
