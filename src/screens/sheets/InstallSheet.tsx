// Установка приложения: кнопка там, где браузер это умеет, иначе пошаговая инструкция.
import { useSyncExternalStore, type ReactNode } from 'react';
import { Zap, WifiOff, Bell, Share, SquarePlus, MoreVertical, MonitorDown, Download, Check } from 'lucide-react';
import { Sheet } from '../../ui/Sheet';
import { Mascot } from '../../ui/kit';
import { canPrompt, platformOf, promptInstall, subscribeInstall, type Platform } from '../../lib/install';
import { toast } from '../../store/ui';

const PERKS: [typeof Zap, string, string][] = [
  [Zap, 'Открывается в одно касание', 'Своя иконка, без адресной строки'],
  [WifiOff, 'Работает без интернета', 'Задачи и таймер всегда под рукой'],
  [Bell, 'Напоминает вовремя', 'Встречи, дедлайны и конец перерыва'],
];

const STEPS: Record<Platform, [ReactNode, string][]> = {
  ios: [[<Share size={18} />, 'Нажми «Поделиться» внизу Safari'], [<SquarePlus size={18} />, 'Выбери «На экран „Домой“»'], [<Check size={18} />, 'Нажми «Добавить»']],
  android: [[<MoreVertical size={18} />, 'Открой меню браузера'], [<Download size={18} />, 'Выбери «Установить приложение»'], [<Check size={18} />, 'Подтверди установку']],
  desktop: [[<MonitorDown size={18} />, 'Нажми значок установки в адресной строке'], [<Check size={18} />, 'Подтверди установку']],
};

export function InstallSheet({ onClose }: { onClose: () => void }) {
  const ready = useSyncExternalStore(subscribeInstall, canPrompt);
  const platform = platformOf(navigator.userAgent, navigator.maxTouchPoints);
  async function install() {
    if (await promptInstall()) toast.success('AchieveIt установлен', 'Иконка уже на экране');
    onClose();
  }
  return (
    <Sheet onClose={onClose} glow="crimson" label="Установить AchieveIt"
      footer={
        <div className="col" style={{ gap: 4 }}>
          {ready
            ? <button className="btn btn-hot btn-block" style={{ height: 58, fontSize: 16 }} onClick={install}><Download size={20} />Установить</button>
            : <button className="btn btn-primary btn-block" style={{ height: 56 }} onClick={onClose}>Понятно</button>}
          {ready && <button className="btn-text" onClick={onClose}>Позже</button>}
        </div>
      }>
      <div style={{ textAlign: 'center', padding: '6px 0 18px' }}>
        <Mascot size={96} style={{ margin: '0 auto', borderRadius: 26, boxShadow: '0 18px 50px var(--accent-glow)' }} />
        <h2 className="display" style={{ fontSize: 22, margin: '16px 0 4px' }}>Установи AchieveIt</h2>
        <div className="muted" style={{ fontSize: 13 }}>Бесплатно, без магазина приложений</div>
      </div>
      <div className="list">
        {ready
          ? PERKS.map(([Ic, title, text]) => (
              <div key={title} className="install-row"><span className="install-ic"><Ic size={18} /></span>
                <span><b>{title}</b><span className="muted">{text}</span></span></div>
            ))
          : STEPS[platform].map(([icon, text], i) => (
              <div key={text} className="install-row"><span className="install-ic">{icon}</span>
                <span><span className="muted">Шаг {i + 1}</span><b>{text}</b></span></div>
            ))}
      </div>
    </Sheet>
  );
}
