import { useId, useState } from 'react';

type Theme = 'system' | 'light' | 'dark';

export default function ThemeSelect() {
  const id = useId();
  const [theme, setTheme] = useState<Theme>(() => {
    const current = document.documentElement.dataset.theme;
    return current === 'light' || current === 'dark' ? current : 'system';
  });

  function applyTheme(next: Theme) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('amnezia-theme', next);
    } catch {
      // The selected theme still applies for the current page.
    }
  }

  return (
    <div className="theme-select">
      <label htmlFor={id}>Тема</label>
      <select id={id} className="input" value={theme} onChange={e => applyTheme(e.target.value as Theme)}>
        <option value="system">Системная</option>
        <option value="light">Светлая</option>
        <option value="dark">Тёмная</option>
      </select>
    </div>
  );
}
