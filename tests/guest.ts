import { connectPlugin } from '@host/plugin-sdk'
void connectPlugin().then(async (sdk) => {
    sdk.ready()
    const id = sdk.pluginId
    const last = await sdk.storage.get('owner')
    await sdk.storage.set('owner', id)
    document.body.textContent = 'READY ' + id + ' ' + sdk.surface + ' ' + (last ?? 'first')
    const input = document.createElement('input')
    input.setAttribute('aria-label', 'fixture')
    document.body.append(input)
    const button = document.createElement('button')
    button.textContent = 'count'
    button.onclick = () => (button.textContent = String((Number(button.textContent) || 0) + 1))
    document.body.append(button)
    Object.assign(window, { sdk })
})
