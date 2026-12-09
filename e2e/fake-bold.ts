import http from 'node:http';

export const FAKE_BOLD_PORT = Number(process.env.FAKE_BOLD_PORT ?? 3092);
export const FAKE_BOLD_KEY = 'e2e-bold-key';

/** Referencias que el Bold simulado responde como pagadas / rechazadas; cualquier otra → 404. */
export const BOLD_FAKE_ORDERS: Record<string, { transaction_id: string; payment_status: string }> = {
  'TEST-BOLD-SYNC': { transaction_id: 'FAKE-TX-APPROVED', payment_status: 'APPROVED' },
  'TEST-BOLD-RECHAZO': { transaction_id: 'FAKE-TX-REJECTED', payment_status: 'REJECTED' },
};

/** Servidor que imita GET /v2/payment-voucher/:referencia de Bold. Nunca habla con el Bold real. */
export function startFakeBold(): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const m = req.url?.match(/^\/v2\/payment-voucher\/([^/?]+)/);
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `x-api-key ${FAKE_BOLD_KEY}`) return send(401, { error: 'unauthorized' });
    const ref = m ? decodeURIComponent(m[1]) : '';
    const hit = BOLD_FAKE_ORDERS[ref];
    if (!hit) return send(404, { error: 'not found' });
    send(200, { payment: { ...hit, reference_id: ref, amount: 1, currency: 'COP' } });
  });
  return new Promise(resolve => server.listen(FAKE_BOLD_PORT, '127.0.0.1', () => resolve(server)));
}
