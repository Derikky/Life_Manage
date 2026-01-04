'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type Account = { id: string; name: string; type: string };
type Category = { id: string; name: string; type: string };

export default function MoneyPage() {
  // マスタデータ（選択肢用）
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  
  // フォーム入力値
  const [txType, setTxType] = useState<'EXPENSE' | 'INCOME' | 'TRANSFER'>('EXPENSE');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [amount, setAmount] = useState('');
  const [selectedAccountFrom, setSelectedAccountFrom] = useState('');
  const [selectedAccountTo, setSelectedAccountTo] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);

  // 初期ロード：口座とカテゴリの読み込み
  useEffect(() => {
    const fetchData = async () => {
      // 口座一覧
      const { data: accData } = await supabase.from('accounts').select('*').order('type');
      if (accData) setAccounts(accData);

      // カテゴリ一覧
      const { data: catData } = await supabase.from('categories').select('*');
      if (catData) setCategories(catData);
    };
    fetchData();
  }, []);

  // 送信処理
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    // テストユーザーID取得（仮）
    const { data: userData } = await supabase.from('users').select('id').limit(1).single();
    const userId = userData?.id;

    // データ構築
    // EXPENSEなら: sourceあり, destinationなし
    // INCOMEなら: sourceなし, destinationあり
    // TRANSFERなら: sourceあり, destinationあり
    const payload = {
      user_id: userId,
      transaction_date: date,
      type: txType,
      amount: Number(amount),
      source_account_id: (txType === 'EXPENSE' || txType === 'TRANSFER') ? selectedAccountFrom : null,
      destination_account_id: (txType === 'INCOME' || txType === 'TRANSFER') ? selectedAccountTo : null,
      category_id: (txType !== 'TRANSFER') ? selectedCategory : null, // 移動にカテゴリは不要（基本は）
      note: note,
      is_confirmed: true // 今回は即時確定として登録
    };

    const { error } = await supabase.from('transactions').insert([payload]);

    if (error) {
      alert('エラー: ' + error.message);
    } else {
      alert('登録しました！');
      setAmount('');
      setNote('');
    }
    setLoading(false);
  };

  // 表示用カテゴリフィルタ（支出を選んでる時は支出カテゴリだけ出すなど）
  const filteredCategories = categories.filter(c => c.type === txType);

  return (
    <div className="p-8 max-w-xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">収支の入力</h1>

      <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6 rounded shadow">
        
        {/* 1. 取引種類の選択タブ */}
        <div className="flex gap-2 p-1 bg-gray-100 rounded">
          {(['EXPENSE', 'INCOME', 'TRANSFER'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTxType(type)}
              className={`flex-1 py-2 rounded text-sm font-bold transition-colors ${
                txType === type 
                  ? (type === 'EXPENSE' ? 'bg-red-500 text-white' : type === 'INCOME' ? 'bg-blue-500 text-white' : 'bg-green-500 text-white') 
                  : 'text-gray-500 hover:bg-gray-200'
              }`}
            >
              {type === 'EXPENSE' ? '支出' : type === 'INCOME' ? '収入' : '資金移動'}
            </button>
          ))}
        </div>

        {/* 2. 日付と金額 */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">日付</label>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full p-2 border rounded" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">金額</label>
            <input type="number" required placeholder="¥0" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full p-2 border rounded text-right" />
          </div>
        </div>

        {/* 3. 口座選択 (取引タイプによって出し分けるロジック) */}
        {/* 出金元 (支出 or 移動) */}
        {(txType === 'EXPENSE' || txType === 'TRANSFER') && (
          <div>
            <label className="block text-sm font-medium mb-1">
              {txType === 'TRANSFER' ? 'どこから移動する？ (出金元)' : 'どの財布/カードで払う？'}
            </label>
            <select required value={selectedAccountFrom} onChange={(e) => setSelectedAccountFrom(e.target.value)} className="w-full p-2 border rounded bg-gray-50">
              <option value="">選択してください</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.type})</option>)}
            </select>
          </div>
        )}

        {/* 入金先 (収入 or 移動) */}
        {(txType === 'INCOME' || txType === 'TRANSFER') && (
          <div>
            <label className="block text-sm font-medium mb-1">
              {txType === 'TRANSFER' ? 'どこへ移動する？ (入金先)' : 'どこに入金する？'}
            </label>
            <select required value={selectedAccountTo} onChange={(e) => setSelectedAccountTo(e.target.value)} className="w-full p-2 border rounded bg-gray-50">
              <option value="">選択してください</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.type})</option>)}
            </select>
          </div>
        )}

        {/* 4. カテゴリ選択 (移動の場合は不要) */}
        {txType !== 'TRANSFER' && (
          <div>
            <label className="block text-sm font-medium mb-1">カテゴリ</label>
            <select required value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="w-full p-2 border rounded">
              <option value="">選択してください</option>
              {filteredCategories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </div>
        )}

        {/* 5. メモ */}
        <div>
          <label className="block text-sm font-medium mb-1">メモ</label>
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="コンビニ、ATMなど" className="w-full p-2 border rounded" />
        </div>

        <button type="submit" disabled={loading} className="w-full py-3 bg-black text-white rounded font-bold hover:bg-gray-800 disabled:opacity-50">
          {loading ? '送信中...' : '登録する'}
        </button>
      </form>
    </div>
  );
}