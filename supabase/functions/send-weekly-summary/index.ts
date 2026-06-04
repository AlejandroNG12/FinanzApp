import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type Profile = { user_id: string };
type PushToken = { token: string };
type Totals = { income: number; expense: number };

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabase = createClient(supabaseUrl, serviceRoleKey);

Deno.serve(async (req) => {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((day + 6) % 7));
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const { data: preferences, error } = await supabase
    .from('notification_preferences')
    .select('user_id')
    .eq('weekly_summary', true);

  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  for (const preference of preferences as Profile[]) {
    const totals = await getTotals(preference.user_id, monday.toISOString(), sunday.toISOString());
    const body = `Semana: ${formatCurrency(totals.income)} ingresados, ${formatCurrency(totals.expense)} gastados.`;
    sent += await sendToUser(preference.user_id, 'Resumen semanal', body, { url: '/' });
  }

  return json({ sent });
});

async function getTotals(userId: string, from: string, to: string): Promise<Totals> {
  const { data } = await supabase
    .from('transactions')
    .select('type, amount')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to);

  return (data ?? []).reduce((totals, tx) => {
    if (tx.type === 'income') totals.income += Number(tx.amount);
    if (tx.type === 'expense') totals.expense += Number(tx.amount);
    return totals;
  }, { income: 0, expense: 0 });
}

async function sendToUser(userId: string, title: string, body: string, data: Record<string, string>) {
  const { data: tokens } = await supabase.from('push_tokens').select('token').eq('user_id', userId);
  const messages = (tokens as PushToken[] | null ?? []).map(({ token }) => ({ to: token, title, body, data }));
  if (messages.length === 0) return 0;

  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(messages),
  });

  return messages.length;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(amount);
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}
