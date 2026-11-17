import { useEffect, useRef, useState } from 'react';
import { Zap, Mic, MicOff, Send, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useToast } from '../lib/hooks';
import { api } from '../lib/api';
import { localDateStr } from '../lib/utils';
import { logCapture } from '../lib/metrics';
import { useQueryClient } from '@tanstack/react-query';

type CaptureKind = 'task' | 'insight' | 'resource' | 'note';

const KINDS: { key: CaptureKind; label: string; icon: string; hint: string; color: string }[] = [
  { key: 'task', label: '任务', icon: '✅', hint: '要做什么？', color: '#8B5CF6' },
  { key: 'insight', label: '感悟', icon: '💡', hint: '记下此刻的想法…', color: '#F43F5E' },
  { key: 'resource', label: '资料', icon: '📁', hint: '值得收藏的资料名称…', color: '#06B6D4' },
  { key: 'note', label: '笔记', icon: '📝', hint: '随手记一笔…', color: '#F59E0B' },
];

const PRIORITIES: { key: string; label: string; color: string }[] = [
  { key: 'low', label: '低', color: '#9CA3AF' },
  { key: 'medium', label: '中', color: '#F59E0B' },
  { key: 'high', label: '高', color: '#EF4444' },
];

export function QuickCapturePage() {
  const { show, ToastEl } = useToast();
  const queryClient = useQueryClient();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const recRef = useRef<any>(null);
  const startedAtRef = useRef<number>(Date.now());
  const [kind, setKind] = useState<CaptureKind>('insight');
  const [text, setText] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);

  const current = KINDS.find(k => k.key === kind)!;
  const SR = typeof window !== 'undefined'
    ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
    : null;
  const [listening, setListening] = useState(false);

  useEffect(() => {
    textRef.current?.focus();
    return () => { try { recRef.current?.stop(); } catch {} };
  }, []);

  const toggleVoice = () => {
    if (listening) {
      try { recRef.current?.stop(); } catch {}
      setListening(false);
      return;
    }
    if (!SR) {
      show('当前浏览器不支持语音输入，请使用 Chrome');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'zh-CN';
      rec.continuous = true;
      rec.interimResults = true;
      const base = text;
      rec.onresult = (e: any) => {
        let finalText = '';
        let interim = '';
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalText += res[0].transcript;
          else interim += res[0].transcript;
        }
        setText((base ? base + ' ' : '') + finalText + interim);
      };
      rec.onerror = () => { setListening(false); show('语音识别出错，请重试'); };
      rec.onend = () => setListening(false);
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch {
      show('无法启动语音输入');
    }
  };

  const buildPayload = (): { module: string; data: any } | null => {
    const value = text.trim();
    if (!value) return null;
    const title = value.length > 30 ? value.slice(0, 30) + '…' : value;
    switch (kind) {
      case 'task':
        return {
          module: 'tasks',
          data: {
            title,
            description: value,
            status: 'todo',
            priority,
            project_id: null,
            due_date: dueDate || '',
            tags: [],
          },
        };
      case 'resource':
        return {
          module: 'resources',
          data: {
            title,
            category: '其他',
            type: '其他',
            url: '',
            description: value,
            rating: 0,
            tags: [],
          },
        };
      case 'note':
        return {
          module: 'insights',
          data: {
            title,
            category: '笔记',
            source: '快速捕捉',
            date: localDateStr(),
            content: value,
          },
        };
      case 'insight':
      default:
        return {
          module: 'insights',
          data: {
            title,
            category: '反思',
            source: '快速捕捉',
            date: localDateStr(),
            content: value,
          },
        };
    }
  };

  const submit = async () => {
    const payload = buildPayload();
    if (!payload) {
      show('先写点什么吧');
      return;
    }
    setSaving(true);
    try {
      await api.create(payload.module, payload.data);
      logCapture(payload.module, Date.now() - startedAtRef.current);
      startedAtRef.current = Date.now();
      await queryClient.invalidateQueries({ queryKey: [payload.module] });
      setLastSaved(`${current.label} · ${titleOf(payload.data)}`);
      setText('');
      setDueDate('');
      show(`已记录到「${current.label}」✓`);
      textRef.current?.focus();
    } catch (e) {
      show('保存失败：' + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="animate-fadeIn mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-xl">
          <Zap className="h-5 w-5 text-amber-500" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold tracking-tight">极速捕捉</h2>
          <p className="text-[13px] text-muted-foreground">想到就记，无需填一堆表单</p>
        </div>
      </div>

      <Card className="p-5">
        {/* 类型切换 */}
        <div className="flex flex-wrap gap-2">
          {KINDS.map(k => (
            <button
              key={k.key}
              onClick={() => { setKind(k.key); textRef.current?.focus(); }}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors ${
                kind === k.key ? 'text-white shadow-sm' : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
              style={kind === k.key ? { backgroundColor: k.color } : undefined}
            >
              <span>{k.icon}</span>{k.label}
            </button>
          ))}
        </div>

        {/* 输入区 */}
        <div className="relative mt-4">
          <textarea
            ref={textRef}
            value={text}
            onChange={e => {
              if (!text) startedAtRef.current = Date.now(); // 新一条开始计时
              setText(e.target.value);
            }}
            onKeyDown={onKeyDown}
            placeholder={current.hint}
            rows={6}
            className="w-full min-w-0 resize-none rounded-lg border border-input bg-background px-4 py-3 text-[15px] leading-relaxed outline-none ring-offset-background placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
          />
          <button
            type="button"
            onClick={toggleVoice}
            title={SR ? '语音输入' : '当前浏览器不支持语音输入'}
            className={`absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
              listening ? 'bg-red-500 text-white animate-pulse' : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        </div>

        {/* 任务专属：优先级 + 截止日 */}
        {kind === 'task' && (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-muted-foreground">优先级</span>
              {PRIORITIES.map(p => (
                <button
                  key={p.key}
                  onClick={() => setPriority(p.key)}
                  className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                    priority === p.key ? 'text-white' : 'bg-muted text-muted-foreground'
                  }`}
                  style={priority === p.key ? { backgroundColor: p.color } : undefined}
                >{p.label}</button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-muted-foreground">截止日</span>
              <input
                type="date"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-[13px]"
              />
            </div>
          </div>
        )}

        {/* 提交 */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[12px] text-muted-foreground">
            {SR ? 'Ctrl / ⌘ + Enter 快速保存 · 支持语音' : 'Ctrl / ⌘ + Enter 快速保存'}
          </span>
          <Button onClick={submit} disabled={saving || !text.trim()}>
            {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
            保存
          </Button>
        </div>
      </Card>

      {/* 最近保存反馈（连续捕捉时给确认感） */}
      {lastSaved && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>刚刚已保存：{lastSaved} — 可以继续记下一条</span>
        </div>
      )}

      <p className="text-center text-[12px] text-muted-foreground">
        连续记录模式：保存后输入框自动清空，无需离开本页
      </p>

      {ToastEl}
    </div>
  );
}

function titleOf(data: any): string {
  return data.title || (typeof data.content === 'string' ? data.content.slice(0, 20) : '') || '记录';
}
