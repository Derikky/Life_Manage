'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// 型定義
type Job = { 
  id: string; 
  name: string; 
  hourly_wage: number;
  closing_day: number | null;
  payment_day: number | null;
  payment_month_shift: number;
};

type WorkLog = {
  id: string;
  job_name: string;
  job: Job; 
  start_time: string;
  end_time: string;
  estimated_income: number | null;
  status: string;
  is_paid: boolean;
};

// 給与予定の型
type SalaryProjection = {
  jobName: string;
  targetMonth: string;
  amount: number;
  paymentDate: string;
  logIds: string[];
};

export default function WorkPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [projections, setProjections] = useState<SalaryProjection[]>([]);
  
  // 統計用ステート
  const [totalFutureIncome, setTotalFutureIncome] = useState(0);
  const [currentMonthEarned, setCurrentMonthEarned] = useState(0);
  
  // 入力フォーム用
  const [selectedJobId, setSelectedJobId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('16:00');
  const [breakMinutes, setBreakMinutes] = useState(45);
  const [loading, setLoading] = useState(false);
  const [previewIncome, setPreviewIncome] = useState(0);

  useEffect(() => {
    fetchJobs();
    fetchLogs();
  }, []);

  useEffect(() => {
    calculateIncome();
  }, [selectedJobId, startTime, endTime, breakMinutes, jobs]);

  useEffect(() => {
    if (jobs.length > 0 && !selectedJobId) {
      setSelectedJobId(jobs[0].id);
    }
  }, [jobs]);

  useEffect(() => {
    calculateFutureSalaries();
    calculateStats();
  }, [logs]);

  const fetchJobs = async () => {
    const { data } = await supabase.from('jobs').select('*');
    if (data) setJobs(data);
  };

  const fetchLogs = async () => {
    const { data, error } = await supabase
      .from('work_logs')
      .select(`*, job:jobs(*)`) 
      .order('start_time', { ascending: false });

    if (error) console.error(error);
    if (data) {
      const formatted = data.map((log: any) => ({
        ...log,
        job_name: log.job?.name,
      }));
      setLogs(formatted);
    }
  };

  const calculateIncome = () => {
    const job = jobs.find(j => j.id === selectedJobId);
    if (!job) return;
    const start = new Date(`2000-01-01T${startTime}:00`);
    const end = new Date(`2000-01-01T${endTime}:00`);
    let diffHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
    diffHours -= (breakMinutes / 60);
    if (diffHours < 0) diffHours = 0;
    const income = Math.floor(diffHours * job.hourly_wage);
    setPreviewIncome(income);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const startIso = new Date(`${date}T${startTime}:00`).toISOString();
    const endIso = new Date(`${date}T${endTime}:00`).toISOString();

    const { error } = await supabase.from('work_logs').insert([{
      job_id: selectedJobId,
      start_time: startIso,
      end_time: endIso,
      break_time_minutes: breakMinutes,
      estimated_income: previewIncome,
      status: 'WORKED',
      is_paid: false
    }]);

    if (!error) fetchLogs();
    setLoading(false);
  };

  // 申請可能判定
  const checkDayPayAvailability = (log: WorkLog) => {
    if (log.is_paid) return { canApply: false, reason: '精算済' };
    if ((log.estimated_income ?? 0) <= 0) return { canApply: false, reason: '金額なし' };
    if (!log.job.closing_day) return { canApply: true, reason: '' };

    const workDate = new Date(log.start_time);
    const today = new Date();
    
    let targetClosingDate = new Date(workDate);
    if (workDate.getDate() > log.job.closing_day) {
        targetClosingDate.setMonth(targetClosingDate.getMonth() + 1);
    }
    targetClosingDate.setDate(log.job.closing_day);
    targetClosingDate.setHours(23, 59, 59, 999);

    if (today > targetClosingDate) {
      return { canApply: false, reason: '月給確定済' };
    }
    return { canApply: true, reason: '' };
  };

  const calculateFutureSalaries = () => {
    const groups: { [key: string]: SalaryProjection } = {};
    let total = 0;

    logs.forEach(log => {
      if (log.is_paid || log.status !== 'WORKED' || !log.job.closing_day) return;
      
      const workDate = new Date(log.start_time);
      const day = workDate.getDate();
      let closingMonth = new Date(workDate);
      if (day > log.job.closing_day) {
        closingMonth.setMonth(closingMonth.getMonth() + 1);
      }
      
      const paymentDate = new Date(closingMonth);
      paymentDate.setMonth(paymentDate.getMonth() + log.job.payment_month_shift);
      paymentDate.setDate(log.job.payment_day || 25);
      
      const key = `${log.job.id}-${paymentDate.toISOString()}`;
      
      if (!groups[key]) {
        groups[key] = {
          jobName: log.job_name,
          targetMonth: `${closingMonth.getMonth() + 1}月度`,
          amount: 0,
          paymentDate: paymentDate.toISOString().split('T')[0],
          logIds: []
        };
      }
      groups[key].amount += (log.estimated_income ?? 0);
      groups[key].logIds.push(log.id);
      total += (log.estimated_income ?? 0);
    });

    setProjections(Object.values(groups).sort((a, b) => a.paymentDate.localeCompare(b.paymentDate)));
    setTotalFutureIncome(total); // 合計額を保存
  };

  // ★統計情報の計算（今月の稼ぎなど）
  const calculateStats = () => {
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${now.getMonth() + 1}`; // 例 "2024-5"

    // 今月働いた分の合計（支払済みかどうかに関係なく、労働成果として計算）
    const thisMonthTotal = logs.reduce((sum, log) => {
      const logDate = new Date(log.start_time);
      const logMonthStr = `${logDate.getFullYear()}-${logDate.getMonth() + 1}`;
      
      if (logMonthStr === currentMonthStr) {
        return sum + (log.estimated_income ?? 0);
      }
      return sum;
    }, 0);

    setCurrentMonthEarned(thisMonthTotal);
  };

  const handleDayPay = async (log: WorkLog) => {
    if (!confirm(`${log.estimated_income}円を日払い申請しますか？\n手数料500円が引かれます。`)) return;

    setLoading(true);
    const fee = 500;
    const netIncome = (log.estimated_income ?? 0) - fee;
    if (netIncome < 0) {
      alert('給与より手数料の方が高いため申請できません');
      setLoading(false);
      return;
    }

    const { data: userData } = await supabase.from('users').select('id').limit(1).single();
    const { data: accounts } = await supabase.from('accounts').select('id').eq('type', 'CASH').limit(1);
    const walletId = accounts?.[0]?.id;
    const { data: cats } = await supabase.from('categories').select('id').eq('type', 'INCOME').limit(1);
    const salaryCatId = cats?.[0]?.id;

    const { error: txError } = await supabase.from('transactions').insert([{
      user_id: userData?.id,
      transaction_date: new Date().toISOString(),
      type: 'INCOME',
      amount: netIncome,
      destination_account_id: walletId,
      category_id: salaryCatId,
      note: `日払い(${log.job_name}) 手数料込`,
      is_confirmed: true
    }]);

    if (txError) {
      alert('エラー: ' + txError.message);
    } else {
      await supabase.from('work_logs').update({ is_paid: true }).eq('id', log.id);
      alert(`申請完了！財布に ${netIncome}円 追加されました。`);
      fetchLogs();
    }
    setLoading(false);
  };

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* ★新設: 収入ステータスパネル */}
      <div className="grid grid-cols-2 gap-4 mb-8">
        <div className="bg-gradient-to-r from-yellow-50 to-orange-50 p-6 rounded shadow border-l-4 border-yellow-400">
          <p className="text-yellow-800 font-bold text-sm mb-1">振込待ち給与 (資産見込み)</p>
          <p className="text-3xl font-extrabold text-yellow-900">¥{totalFutureIncome.toLocaleString()}</p>
          <p className="text-xs text-yellow-600 mt-1">※確定した月給の合計</p>
        </div>
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-6 rounded shadow border-l-4 border-blue-400">
          <p className="text-blue-800 font-bold text-sm mb-1">今月の稼ぎ (労働成果)</p>
          <p className="text-3xl font-extrabold text-blue-900">¥{currentMonthEarned.toLocaleString()}</p>
          <p className="text-xs text-blue-600 mt-1">※1日〜今日までに働いた金額</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        
        {/* 左側: 入力フォーム */}
        <div>
          <h1 className="text-2xl font-bold mb-6">労働ログ入力</h1>
          <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6 rounded shadow">
             <div>
              <label className="block text-sm font-medium mb-1">勤務先</label>
              <select 
                value={selectedJobId} 
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="w-full p-2 border rounded"
              >
                {jobs.map(job => (
                  <option key={job.id} value={job.id}>{job.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="p-2 border rounded" />
              <input type="number" value={breakMinutes} onChange={(e) => setBreakMinutes(Number(e.target.value))} className="p-2 border rounded" placeholder="休憩(分)" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="p-2 border rounded" />
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="p-2 border rounded" />
            </div>
            <div className="bg-blue-50 p-2 text-center text-blue-800 font-bold">
              予想給与: ¥{previewIncome.toLocaleString()}
            </div>
            <button type="submit" disabled={loading} className="w-full py-3 bg-blue-600 text-white rounded font-bold">保存</button>
          </form>

          {/* 未来の給料日予測リスト */}
          <div className="mt-8">
            <h2 className="text-lg font-bold mb-3 text-gray-700">💰 振込予定の内訳</h2>
            <div className="space-y-3">
              {projections.length === 0 && <p className="text-sm text-gray-400">未払いの給与はありません</p>}
              {projections.map((proj, idx) => (
                <div key={idx} className="bg-white border-l-4 border-yellow-200 p-3 rounded shadow-sm flex justify-between items-center">
                  <div>
                    <div className="font-bold text-gray-800">{proj.paymentDate}</div>
                    <div className="text-xs text-gray-500">{proj.jobName} ({proj.targetMonth}分)</div>
                  </div>
                  <div className="font-bold text-lg text-gray-800">
                    ¥{proj.amount.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 右側: 履歴リスト */}
        <div>
          <h2 className="text-xl font-bold mb-4">最近の労働履歴</h2>
          <div className="space-y-3 h-[600px] overflow-y-auto">
            {logs.map((log) => {
              const availability = checkDayPayAvailability(log);
              
              return (
                <div key={log.id} className={`border p-4 rounded bg-white flex justify-between items-center shadow-sm ${log.is_paid ? 'opacity-50 bg-gray-100' : ''}`}>
                  <div>
                    <div className="font-bold">{log.job_name}</div>
                    <div className="text-sm text-gray-500">
                      {new Date(log.start_time).toLocaleDateString()} {new Date(log.start_time).getHours()}:{new Date(log.start_time).getMinutes().toString().padStart(2,'0')} - ...
                    </div>
                    <div className="mt-1">
                      {log.is_paid ? (
                        <span className="text-xs bg-gray-300 text-gray-700 px-1 rounded">精算済</span>
                      ) : !availability.canApply && availability.reason === '月給確定済' ? (
                        <span className="text-xs bg-purple-100 text-purple-700 px-1 rounded">月給確定済</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right flex flex-col items-end gap-1">
                    <div className="font-bold text-green-600">+¥{(log.estimated_income ?? 0).toLocaleString()}</div>
                    {availability.canApply && (
                      <button 
                        onClick={() => handleDayPay(log)}
                        className="text-xs bg-orange-100 text-orange-700 border border-orange-200 px-2 py-1 rounded hover:bg-orange-200 font-bold"
                      >
                        ⚡ 日払い申請
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}