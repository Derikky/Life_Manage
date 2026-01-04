'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function Home() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [futureSalary, setFutureSalary] = useState(0);
  const [realAssets, setRealAssets] = useState(0);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    // 1. 口座残高の取得
    const { data: accData } = await supabase.from('view_account_balances').select('*');
    if (accData) {
      setAccounts(accData);
      // 実質資産の計算 (現金資産 + 銀行資産 + クレカ負債(マイナス))
      const total = accData.reduce((sum, acc) => sum + acc.current_balance, 0);
      setRealAssets(total);
    }

    // 2. タスクの取得と優先度計算
    const { data: taskData } = await supabase
      .from('tasks')
      .select('*')
      .neq('status', 'DONE'); // 完了済みは除外

    if (taskData) {
      // 優先度スコアリングロジック
      const scoredTasks = taskData.map((t) => {
        const today = new Date().getTime();
        const deadline = t.deadline ? new Date(t.deadline).getTime() : today + 86400000 * 7; // 期限なしは7日後扱い
        const diffDays = Math.max(0.1, (deadline - today) / (1000 * 60 * 60 * 24)); // 残り日数
        
        // スコア = (重要度^2) / 残り日数
        // 重要度が高いほど、日数が少ないほどスコアが高くなる
        const score = (Math.pow(t.importance, 2) * 10) / diffDays;
        
        return { ...t, score, diffDays };
      });

      // スコア降順でソートして上位5件を表示
      setTasks(scoredTasks.sort((a, b) => b.score - a.score).slice(0, 5));
    }

    // 3. 未来の給与予定額 (WorkLogsから計算)
    // 簡易的に「未払いのWORKEDログ」の合計を取得
    const { data: workData } = await supabase
      .from('work_logs')
      .select('estimated_income')
      .eq('is_paid', false)
      .eq('status', 'WORKED');
    
    if (workData) {
      const total = workData.reduce((sum, log) => sum + (log.estimated_income ?? 0), 0);
      setFutureSalary(total);
    }
  };

  return (
    <div className="space-y-8">
      
      {/* エリア1: 資産状況サマリー (ERPの最重要指標) */}
      <section className="grid md:grid-cols-3 gap-4">
        {/* 実質資産カード */}
        <div className={`p-6 rounded-lg shadow-md text-white ${realAssets >= 0 ? 'bg-gradient-to-br from-blue-600 to-blue-800' : 'bg-gradient-to-br from-red-600 to-red-800'}`}>
          <h2 className="text-sm font-medium opacity-80">実質手持ち資産 (Net Worth)</h2>
          <p className="text-4xl font-bold mt-2">¥{realAssets.toLocaleString()}</p>
          <p className="text-xs mt-2 opacity-70">
            {realAssets >= 0 ? '健全な状態です' : '危険：負債が資産を上回っています'}
          </p>
        </div>

        {/* 振込待ち給与カード */}
        <div className="p-6 rounded-lg shadow-md bg-white border border-gray-200">
          <h2 className="text-sm font-bold text-gray-500">労働による債権 (振込待ち)</h2>
          <div className="flex items-end gap-2 mt-2">
            <p className="text-3xl font-bold text-yellow-600">¥{futureSalary.toLocaleString()}</p>
            <span className="text-sm text-gray-400 mb-1">未回収</span>
          </div>
          <p className="text-xs text-gray-400 mt-2">これが振り込まれると資産が増えます</p>
        </div>

        {/* クレジットカード負債アラート */}
        <div className="p-6 rounded-lg shadow-md bg-white border border-gray-200">
          <h2 className="text-sm font-bold text-gray-500">カード利用額 (来月以降の支払)</h2>
          {accounts.filter(a => a.type === 'CREDIT').map(acc => (
            <div key={acc.id} className="mt-2 flex justify-between items-center border-b pb-1 last:border-0">
              <span className="text-sm">{acc.name}</span>
              <span className="font-bold text-red-500">¥{Math.abs(acc.current_balance).toLocaleString()}</span>
            </div>
          ))}
          {accounts.filter(a => a.type === 'CREDIT').length === 0 && (
            <p className="text-sm text-gray-400 mt-2">登録されたカードはありません</p>
          )}
        </div>
      </section>

      <div className="grid md:grid-cols-3 gap-8">
        
        {/* エリア2: 今やるべきこと (AI推奨順序) */}
        <section className="md:col-span-2">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold flex items-center gap-2">
              🔥 優先タスク (推奨順)
            </h2>
            <Link href="/tasks" className="text-sm text-blue-600 hover:underline">すべて見る &rarr;</Link>
          </div>
          
          <div className="space-y-3">
            {tasks.length === 0 && <p className="text-gray-400">タスクはありません。素晴らしい！</p>}
            {tasks.map((task, index) => (
              <div key={task.id} className="bg-white p-4 rounded shadow-sm border-l-4 border-blue-500 flex justify-between items-center hover:bg-gray-50 transition">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                      No.{index + 1}
                    </span>
                    <h3 className="font-bold">{task.title}</h3>
                  </div>
                  <div className="text-sm text-gray-500 mt-1 flex gap-3">
                    <span>重要度: {"★".repeat(task.importance)}</span>
                    <span className={`${task.diffDays < 1 ? 'text-red-500 font-bold' : ''}`}>
                      期限: {task.deadline ? new Date(task.deadline).toLocaleDateString() : 'なし'} 
                      {task.deadline && ` (あと${Math.floor(task.diffDays)}日)`}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="block text-xs text-gray-400">推奨スコア</span>
                  <span className="text-lg font-bold text-gray-700">{Math.floor(task.score)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* エリア3: 口座別残高リスト */}
        <section>
          <h2 className="text-xl font-bold mb-4">🏦 口座残高</h2>
          <div className="bg-white rounded shadow overflow-hidden">
            {accounts.filter(a => a.type !== 'CREDIT').map((acc) => (
              <div key={acc.id} className="p-4 border-b last:border-0 flex justify-between items-center">
                <div>
                  <p className="font-bold text-sm">{acc.name}</p>
                  <p className="text-xs text-gray-400">{acc.type}</p>
                </div>
                <p className="font-bold text-gray-700">¥{acc.current_balance.toLocaleString()}</p>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <Link href="/money" className="block w-full text-center py-2 bg-gray-900 text-white rounded hover:bg-gray-700 transition">
              + 収支を入力する
            </Link>
          </div>
        </section>

      </div>
    </div>
  );
}