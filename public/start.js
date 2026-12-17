// FduNav-Mobile serves plugins on separate loopback origins. This selects the
// matching UI only. Each bundle still authenticates with its host via the SDK.
const mobile = location.protocol === 'http:' && location.hostname === '127.0.0.1'
const entry = mobile ? './assets/mobile' : './assets/desktop'
const style = document.createElement('link')
style.rel = 'stylesheet'
style.href = entry + '.css'
document.head.appendChild(style)
// Insert the script synchronously while parsing. The parent posts the SDK
// handshake on iframe load, so a late dynamic import can miss the only message.
const bundle = document.createElement('script')
bundle.type = 'module'
bundle.src = entry + '.js'
document.head.appendChild(bundle)
