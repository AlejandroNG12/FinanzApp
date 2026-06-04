import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type Profile = { user_id: string };
type PushToken = { token: string };
type Transaction = {
  date: string;
  description: string | null;
  type: 'expense' | 'income' | 'transfer';
  amount: number;
  notes: string | null;
  tags: string[] | null;
  account?: { name: string } | null;
  category?: { name: string } | null;
};

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabase = createClient(supabaseUrl, serviceRoleKey);

Deno.serve(async () => {
  const now = new Date();
  const firstOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const firstOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastOfPreviousMonth = new Date(firstOfCurrentMonth.getTime() - 1);
  const month = firstOfPreviousMonth.getMonth() + 1;
  const year = firstOfPreviousMonth.getFullYear();

  const { data: preferences, error } = await supabase
    .from('notification_preferences')
    .select('user_id')
    .eq('monthly_summary', true);

  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  for (const preference of preferences as Profile[]) {
    const transactions = await getTransactions(preference.user_id, firstOfPreviousMonth.toISOString(), lastOfPreviousMonth.toISOString());
    const csv = transactionsToCSV(transactions);
    const path = `${preference.user_id}/${year}-${String(month).padStart(2, '0')}.csv`;

    const { error: uploadError } = await supabase.storage
      .from('reports')
      .upload(path, new Blob([csv], { type: 'text/csv;charset=utf-8' }), {
        contentType: 'text/csv;charset=utf-8',
        upsert: true,
      });

    if (uploadError) continue;

    await supabase.from('monthly_reports').upsert({
      user_id: preference.user_id,
      month,
      year,
      file_url: path,
      generated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,month,year' });

    sent += await sendToUser(preference.user_id, 'Reporte mensual disponible', `El CSV de ${formatReportMonth(month, year)} ya está en tu histórico.`, { url: '/reports' });
  }

  return json({ sent });
});

async function getTransactions(userId: string, from: string, to: string): Promise<Transaction[]> {
  const { data } = await supabase
    .from('transactions')
    .select('date, description, type, amount, notes, tags, account:accounts(name), category:categories(name)')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to)
    .order('date', { ascending: true });

  return data ?? [];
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

function transactionsToCSV(transactions: Transaction[]) {
  const headers = ['Fecha', 'Descripción', 'Categoría', 'Tipo', 'Importe', 'Cuenta', 'Notas', 'Etiquetas'];
  const rows = transactions.map((tx) => [
    new Intl.DateTimeFormat('es-ES').format(new Date(tx.date)),
    tx.description ?? '',
    tx.category?.name ?? '',
    tx.type === 'expense' ? 'Gasto' : tx.type === 'income' ? 'Ingreso' : 'Transferencia',
    Number(tx.amount).toFixed(2).replace('.', ','),
    tx.account?.name ?? '',
    tx.notes ?? '',
    (tx.tags ?? []).join('; '),
  ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
}

function formatReportMonth(month: number, year: number) {
  return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}
