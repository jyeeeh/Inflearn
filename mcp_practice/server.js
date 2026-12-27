import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';

const role = process.env.USER_ROLE ?? 'staff';

const items = [
  { id: 1, name: '러닝 신발', price: 89000 },
  { id: 2, name: '등산 신발', price: 129000 },
  { id: 3, name: '캔버스 가방', price: 45000 },
];

const orders = [
  { order_no: 'A-1001', item: '러닝 신발', cost: 41000, phone: '010-0000-0001' },
  { order_no: 'A-1002', item: '캔버스 가방', cost: 18000, phone: '010-0000-0002' },
];

const deliveries = [
    { order_no: 'A-1001', status: '배송중', arrive_date: '2026-12-29' },
    { order_no: 'A-1002', status: '배송 완료', arrive_date: '2026-12-27' },
    { order_no: 'A-1003', status: '배송 준비', arrive_date: '2026-12-30' },
];

const reply = (data) => ({
  content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
});

function createServer() {
  const server = new McpServer({ name: 'my-shop', version: '1.0.0' });

  server.registerTool(
    'find_item',
    {
      description: '상품 이름으로 쇼핑몰 상품을 찾는다',
      inputSchema: z.object({ word: z.string() }),
    },
    async ({ word }) => reply(items.filter((i) => i.name.includes(word)))
  );

  server.registerTool(
    'view_orders',
    {
      description: '최근 주문 내역을 보여준다',
      inputSchema: z.object({ count: z.number().int().min(1).max(10) }),
    },
    async ({ count }) =>
      reply(
        orders.slice(0, count).map((o) => ({
          order_no: o.order_no,
          item: o.item,
          cost: role === 'seller' ? o.cost : '*', // 원가는 판매자만
          phone: '*', // 전화번호는 항상 가림
        }))
      )
  );

  server.registerTool(
    'track_delivery',
    {
      description: '주문번호로 배송 상태를 조회한다',
      inputSchema: z.object({ order_no: z.string() }),
    },
    async ({ order_no }) =>
      reply(deliveries.filter((d) => d.order_no === order_no))
  );

   server.registerTool(
    'notify_slack',
    {
      description: '주문의 배송 상태를 Slack으로 알린다',
      inputSchema: z.object({ order_no: z.string() }),
    },
    async ({ order_no }) => {
      const message = (text) => ({ content: [{ type: 'text', text }] });

      const d = deliveries.find((x) => x.order_no === order_no);
      if (!d) return message('주문을 찾을 수 없습니다.');

      const res = await fetch(process.env.SLACK_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
                    text: `📦 ${d.order_no} ${d.status} (도착일: ${d.arrive_date})`,
        }),
      });
      return message(res.ok ? 'Slack으로 알림을 보냈습니다.' : 'Slack 전송에 실패했습니다.');
    }
  );
  return server;
}

serveStdio(createServer);