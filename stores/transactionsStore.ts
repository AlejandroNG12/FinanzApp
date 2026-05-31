import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { Transaction } from '@/types/database';

interface TransactionsState {
  transactions: Transaction[];
  loading: boolean;
  error: string | null;
  fetchTransactions: (month?: number, year?: number) => Promise<void>;
  addTransaction: (tx: Omit<Transaction, 'id' | 'user_id' | 'created_at'>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
}

export const useTransactionsStore = create<TransactionsState>((set, get) => ({
  transactions: [],
  loading: false,
  error: null,

  fetchTransactions: async (month, year) => {
    set({ loading: true, error: null });
    try {
      let query = supabase
        .from('transactions')
        .select('*, account:accounts(*), category:categories(*)')
        .order('date', { ascending: false });

      if (month && year) {
        const from = new Date(year, month - 1, 1).toISOString();
        const to = new Date(year, month, 0, 23, 59, 59).toISOString();
        query = query.gte('date', from).lte('date', to);
      }

      const { data, error } = await query;
      if (error) throw error;
      set({ transactions: data ?? [] });
    } catch (e: any) {
      set({ error: e.message });
    } finally {
      set({ loading: false });
    }
  },

  addTransaction: async (tx) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('transactions')
      .insert({ ...tx, user_id: user.id })
      .select('*, account:accounts(*), category:categories(*)')
      .single();

    if (error) throw error;
    set((state) => ({ transactions: [data, ...state.transactions] }));
  },

  deleteTransaction: async (id) => {
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) throw error;
    set((state) => ({
      transactions: state.transactions.filter((t) => t.id !== id),
    }));
  },
}));
