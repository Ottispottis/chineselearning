import { analyse, type Analysis } from './analyse'
import { Net } from './net'
import { Recognizer } from './recognize'

// Laskenta omassa säikeessään, jotta animaatiot eivät nyi. Ääni käy vain täällä, puhelimen sisällä.

export type Request = { kind: 'model'; file: ArrayBuffer } | { kind: 'check'; id: number; audio: Float32Array; pinyins: string[]; center: number | null }
export type Response = { kind: 'ready'; fast: boolean } | { kind: 'broken'; message: string } | { kind: 'result'; id: number; result: Analysis } | { kind: 'failed'; id: number; message: string }

let recognizer: Recognizer | null = null
const reply = (r: Response) => (self as unknown as { postMessage: (r: Response) => void }).postMessage(r)

self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.kind === 'model') {
    try {
      const net = new Net(data.file)
      recognizer = new Recognizer(net)
      // Ensimmäinen ajo kääntää koodin nopeaksi, joten tehdään se ennen ensimmäistä oikeaa sanaa.
      recognizer.check(new Float32Array(8000).fill(1e-4), ['mā'], -1)
      reply({ kind: 'ready', fast: net.maths.fast })
    } catch (err) {
      recognizer = null
      reply({ kind: 'broken', message: String(err) })
    }
    return
  }
  try {
    reply({ kind: 'result', id: data.id, result: analyse(data.audio, data.pinyins, recognizer, data.center) })
  } catch (err) {
    reply({ kind: 'failed', id: data.id, message: String(err) })
  }
}
