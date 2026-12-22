// Zernio giả cho e2e: serve.mjs chạy nó và trỏ `next start` vào đây (ZERNIO_API_BASE=http://127.0.0.1:3298,
// ZERNIO_API_KEY=e2e), nên e2e không bao giờ gửi tin thật. Đường dẫn và thân trả về như Zernio thật
// (src/lib/inbox/social/zernio.ts): POST /messages, POST /comments/:id/replies, POST /comments/:id/private-replies.
import http from 'node:http'

/** @param {number} port @returns {Promise<{ close(): Promise<void> }>} */
export function startZernioMock(port) {
  let n = 0
  const server = http.createServer((req, res) => {
    // Đọc hết thân rồi mới trả lời (mock không cần nội dung).
    req.resume()
    req.on('end', () => {
      const path = (req.url ?? '').split('?')[0]
      const send = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(body))
      }
      if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' })
      // Sai khóa (serve.mjs truyền ZERNIO_API_KEY=e2e) hay thiếu Idempotency-Key thì từ chối: e2e bắt được cấu hình sai.
      if (req.headers.authorization !== 'Bearer e2e') return send(401, { error: 'unauthorized' })
      if (!req.headers['idempotency-key']) return send(400, { error: 'missing_idempotency_key' })
      if (path === '/messages') return send(200, { conversationId: 'c', messageId: `m_e2e_${++n}` })
      if (/^\/comments\/[^/]+\/replies$/.test(path)) {
        return send(201, { id: `r_e2e_${++n}`, platformCommentId: 'p', platform: 'facebook', isReply: true })
      }
      if (/^\/comments\/[^/]+\/private-replies$/.test(path)) {
        return send(201, { messageId: `pm_e2e_${++n}`, platform: 'facebook' })
      }
      return send(404, { error: 'not_found' })
    })
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve({ close: () => new Promise((done) => server.close(() => done())) })
    })
  })
}
