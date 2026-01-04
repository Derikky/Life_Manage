'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

// Supabaseクライアントの初期化
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// タスクの型定義
type Task = {
  id: string;
  title: string;
  importance: number;
  deadline: string | null;
  status: 'TODO' | 'DOING' | 'DONE';
};

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [importance, setImportance] = useState(3);
  const [loading, setLoading] = useState(false);

  // 初回ロード時にタスク一覧を取得
  useEffect(() => {
    fetchTasks();
  }, []);

  const fetchTasks = async () => {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .order('deadline', { ascending: true }); // 期限が近い順
    
    if (error) console.error('Error:', error);
    else setTasks(data || []);
  };

  // タスク追加処理
  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle) return;
    setLoading(true);

    // テストユーザーID（先ほどSQLで作ったユーザーIDを仮で使用）
    // 本来はログイン中のユーザーIDを使いますが、開発中は仮置きで動かします
    // ★重要: SQLでデータを入れた際の user_id を特定して入れる必要がありますが、
    // 今回は「誰でもいいから最初のユーザー」のIDを自動で拾うロジックにします。
    const { data: userData } = await supabase.from('users').select('id').limit(1).single();
    const testUserId = userData?.id;

    const { error } = await supabase.from('tasks').insert([
      {
        user_id: testUserId, // 仮のユーザーID
        title: newTaskTitle,
        importance: importance,
        status: 'TODO',
        deadline: new Date(Date.now() + 86400000 * 3).toISOString(), // 仮で3日後を期限に
      },
    ]);

    if (error) {
      alert('エラーが発生しました: ' + error.message);
    } else {
      setNewTaskTitle(''); // 入力欄をクリア
      fetchTasks(); // リストを再取得
    }
    setLoading(false);
  };

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">タスク管理</h1>

      {/* 入力フォーム */}
      <form onSubmit={addTask} className="mb-8 p-4 bg-gray-100 rounded shadow-sm">
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="新しいタスクを入力..."
            className="flex-1 p-2 border rounded"
          />
          <select 
            value={importance} 
            onChange={(e) => setImportance(Number(e.target.value))}
            className="p-2 border rounded"
          >
            <option value="5">重要度: S (5)</option>
            <option value="4">重要度: A (4)</option>
            <option value="3">重要度: B (3)</option>
            <option value="2">重要度: C (2)</option>
            <option value="1">重要度: D (1)</option>
          </select>
        </div>
        <button 
          type="submit" 
          disabled={loading}
          className="w-full bg-blue-600 text-white p-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? '追加中...' : 'タスクを追加'}
        </button>
      </form>

      {/* タスクリスト表示 */}
      <div className="space-y-3">
        {tasks.map((task) => (
          <div key={task.id} className="border p-4 rounded flex justify-between items-center hover:bg-gray-50">
            <div>
              <div className="font-bold">{task.title}</div>
              <div className="text-sm text-gray-500">
                重要度: {task.importance} / 期限: {task.deadline ? new Date(task.deadline).toLocaleDateString() : 'なし'}
              </div>
            </div>
            <span className={`px-2 py-1 text-xs rounded ${
              task.status === 'DONE' ? 'bg-gray-200' : 'bg-green-100 text-green-800'
            }`}>
              {task.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}