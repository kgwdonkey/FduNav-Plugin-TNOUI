import { connectPlugin } from './sdk'

// The dashboard reads its layout during module initialization. Share the
// original handshake with it rather than opening a second connection.
export const connection = connectPlugin()
