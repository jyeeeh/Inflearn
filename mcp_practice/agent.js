import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

function pickTool(question) {
  if (question.includes('알림')) {
    const order_no = question.match(/A-\d+/)?.[0] ?? '';
    return { name: 'notify_slack', arguments: { order_no } };
  }  
  if (question.includes('배송')) {
    const order_no = question.match(/A-\d+/)?.[0] ?? '';
    return { name: 'track_delivery', arguments: { order_no } };
  }
  if (question.includes('주문')) {
    return { name: 'view_orders', arguments: { count: 5 } };
  }
  const word = ['신발', '가방'].find((w) => question.includes(w));
  if (word) return { name: 'find_item', arguments: { word } };
  return null;
}

export async function askAgent(question, role) {
  const client = new Client({ name: 'shop-agent', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['server.js'],
    env: { ...process.env, USER_ROLE: role },
  });

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    console.log('사용 가능한 도구:', tools.map((t) => t.name));

    const picked = pickTool(question);
    if (!picked) return { tool: null, answer: '찾을 수 없음' };

    const result = await client.callTool(picked);
    return { tool: picked.name, answer: result.content[0].text };
  } finally {
    await client.close();
  }
}