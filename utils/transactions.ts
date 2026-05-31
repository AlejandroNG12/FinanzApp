import { Transaction } from '@/types/database';

export function isTransferTransaction(tx: Pick<Transaction, 'tags' | 'description'>) {
  return tx.tags?.includes('transfer') || tx.description?.toLowerCase().startsWith('transferencia');
}

export function getTransferGroupId(tx: Pick<Transaction, 'tags'>) {
  return tx.tags?.find((tag) => tag.startsWith('transfer:')) ?? null;
}

export function getBalanceDelta(tx: Pick<Transaction, 'type' | 'amount'>) {
  return tx.type === 'income' ? Number(tx.amount) : -Number(tx.amount);
}

export function getReverseBalanceDelta(tx: Pick<Transaction, 'type' | 'amount'>) {
  return -getBalanceDelta(tx);
}
