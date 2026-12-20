// The components in src/ also run inside Framer. On this website, these small stand-ins replace Framer's own library.
export const addPropertyControls = () => {}
export const ControlType = new Proxy({}, { get: (_, k) => k })
export const RenderTarget = { canvas: 'CANVAS', export: 'EXPORT', preview: 'PREVIEW', current: () => 'PREVIEW' }
