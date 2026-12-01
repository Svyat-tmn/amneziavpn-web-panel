import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { clientsApi, type AdminClientRecord } from '../api';
import { protocolTitle } from '../protocols';
import ClientLimitsModal from './server/ClientLimitsModal';
import ClientModal from './server/ClientModal';
import StatsModal from './server/StatsModal';
import { formatExpiryDate } from './server/ExpiryDateField';
import { formatBytes, formatRelativeTime } from './server/format';

const WEEK = 7 * 86400;
const STATES = {
  online: { label: 'Онлайн', tone: 'success' },
  available: { label: 'Доступен', tone: 'neutral' },
  limit: { label: 'Лимит исчерпан', tone: 'warning' },
  pending: { label: 'Ожидает отключения', tone: 'warning' },
  expired: { label: 'Срок истёк', tone: 'danger' },
};

function clientState(client: AdminClientRecord, now: number): keyof typeof STATES {
  if (client.expires_at && client.expires_at <= now) return client.suspended_at ? 'expired' : 'pending';
  if (client.suspended_at) return 'limit';
  return client.online ? 'online' : 'available';
}

function expiry(client: AdminClientRecord): string {
  if (client.expires_on) return formatExpiryDate(client.expires_on);
  if (client.expires_at) return new Date(client.expires_at * 1000).toLocaleDateString('ru-RU');
  return 'Бессрочно';
}

function protocol(client: AdminClientRecord): string {
  return protocolTitle({ type: client.protocol_type, config: { protocolVersion: client.protocol_version } });
}

function Status({ state }: { state: keyof typeof STATES }) {
  const { label, tone } = STATES[state];
  return <span className={`client-status client-status--${tone}`}>{label}</span>;
}

export default function ClientsPage() {
  const [params, setParams] = useSearchParams();
  const [clients, setClients] = useState<AdminClientRecord[] | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [modal, setModal] = useState<'limits' | 'config' | 'stats' | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const query = params.get('q') ?? '';
  const server = params.get('server') ?? '';
  const owner = params.get('owner') ?? '';
  const status = params.get('status') ?? '';
  const selected = clients?.find(c => c.id === params.get('client'));
  const selectedId = selected?.id;
  const now = Math.floor(Date.now() / 1000);

  useEffect(() => {
    const controller = new AbortController();
    clientsApi.list(controller.signal)
      .then(({ data }) => { setClients(data); setError(''); })
      .catch(() => {
        if (!controller.signal.aborted) setError('Не удалось загрузить клиентов. Проверьте соединение и повторите попытку.');
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (selectedId) title.current?.focus();
  }, [selectedId]);

  const servers = useMemo(() => [...new Map(clients?.map(c => [c.server_id, c.server_name])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'ru')), [clients]);
  const owners = useMemo(() => [...new Set(clients?.flatMap(c => c.owner_username ? [c.owner_username] : []))]
    .sort((a, b) => a.localeCompare(b, 'ru')), [clients]);

  function setFilter(key: string, value: string) {
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  }

  function closeDetails() {
    setModal(null);
    setFilter('client', '');
    trigger.current?.focus();
  }

  const words = query.trim().toLocaleLowerCase('ru');
  const visible = clients?.filter(c => {
    if (server && c.server_id !== server) return false;
    if (owner === 'unassigned' && c.owner_username) return false;
    if (owner.startsWith('user:') && c.owner_username !== owner.slice(5)) return false;
    if (status === 'expiring') {
      if (!c.expires_at || c.expires_at <= now || c.expires_at > now + WEEK) return false;
    } else if (status && clientState(c, now) !== status) return false;
    return !words || `${c.name} ${c.owner_username ?? ''} ${c.server_name} ${protocol(c)}`.toLocaleLowerCase('ru').includes(words);
  });

  return (
    <>
      <header className="page-header workspace-header">
        <div>
          <h1 className="page-title">Клиенты</h1>
          <p className="workspace-caption">VPN‑профили на всех серверах</p>
        </div>
        <button className="btn btn-outline" onClick={() => setRefresh(value => value + 1)}>Обновить</button>
      </header>
      <div className="page-body workspace-body">
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <div className={`client-workspace${selected ? ' client-workspace--split' : ''}`}>
          <section className="client-list" aria-label="Список VPN-клиентов">
            <div className="client-toolbar">
              <input type="search" className="input" aria-label="Поиск клиентов"
                placeholder="Найти клиента, владельца или сервер" value={query} onChange={e => setFilter('q', e.target.value)} />
              <select className="input" aria-label="Фильтр по серверу" value={server} onChange={e => setFilter('server', e.target.value)}>
                <option value="">Все серверы</option>
                {servers.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
              </select>
              <select className="input" aria-label="Фильтр по владельцу" value={owner} onChange={e => setFilter('owner', e.target.value)}>
                <option value="">Все владельцы</option>
                <option value="unassigned">Без владельца</option>
                {owners.map(name => <option value={`user:${name}`} key={name}>{name}</option>)}
              </select>
              <select className="input" aria-label="Фильтр по статусу" value={status} onChange={e => setFilter('status', e.target.value)}>
                <option value="">Все статусы</option>
                <option value="expiring">Истекают за 7 дней</option>
                {Object.entries(STATES).map(([key, state]) => <option value={key} key={key}>{state.label}</option>)}
              </select>
            </div>
            {!clients && !error && <p className="workspace-empty" role="status">Загружаем клиентов…</p>}
            {visible?.length === 0 && <div className="workspace-empty">
              <strong>{clients?.length ? 'Клиенты не найдены' : 'VPN‑клиентов пока нет'}</strong>
              {clients?.length
                ? <button className="btn btn-outline" onClick={() => setParams(selectedId ? { client: selectedId } : {}, { replace: true })}>Сбросить фильтры</button>
                : <Link className="btn btn-outline" to="/servers">Открыть серверы</Link>}
            </div>}
            {!!visible?.length && (
              <div className="client-table-wrap" tabIndex={0} role="region" aria-label="Таблица клиентов">
                <table className="client-table">
                  <thead><tr><th scope="col">Клиент</th><th scope="col">Сервер</th><th scope="col">Владелец</th><th scope="col">Статус</th><th scope="col">Действует до</th></tr></thead>
                  <tbody>{visible.map(c => (
                    <tr key={c.id} data-selected={c.id === selectedId}>
                      <td><button className="client-name" aria-expanded={c.id === selectedId} onClick={e => {
                        trigger.current = e.currentTarget;
                        setModal(null);
                        setFilter('client', c.id);
                      }}>{c.name}</button><small>{protocol(c)}</small></td>
                      <td>{c.server_name}</td>
                      <td>{c.owner_username || '—'}</td>
                      <td><Status state={clientState(c, now)} /></td>
                      <td className="client-expiry">{expiry(c)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            {visible && <footer className="client-list-footer" aria-live="polite">Показано {visible.length} из {clients?.length}</footer>}
          </section>
          {selected && (
            <aside className="client-details" aria-labelledby="client-details-title">
              <div className="client-details-heading">
                <div>
                  <h2 id="client-details-title" ref={title} tabIndex={-1}>{selected.name}</h2>
                  <p>{protocol(selected)}</p>
                </div>
                <button type="button" className="btn btn-ghost" aria-label="Закрыть карточку клиента" onClick={closeDetails}>×</button>
              </div>
              <Status state={clientState(selected, now)} />
              <dl className="client-facts">
                <div><dt>Сервер</dt><dd><Link to={`/server/${selected.server_id}`}>{selected.server_name}</Link></dd></div>
                <div><dt>Владелец</dt><dd>{selected.owner_username || 'Без владельца'}</dd></div>
                <div><dt>Действует до</dt><dd>{expiry(selected)}</dd></div>
                <div><dt>Последняя активность</dt><dd>{selected.last_handshake ? formatRelativeTime(selected.last_handshake) : '—'}</dd></div>
                <div><dt>Трафик сегодня</dt><dd>{formatBytes(selected.used_today)}{selected.daily_limit_bytes > 0 && ` / ${formatBytes(selected.daily_limit_bytes)}`}</dd></div>
              </dl>
              <div className="client-detail-actions">
                <button className="btn btn-primary" onClick={() => setModal('limits')}>{selected.expires_at ? 'Продлить доступ' : 'Установить срок'}</button>
                <button className="btn btn-outline" onClick={() => setModal('stats')}>Статистика</button>
                {!!selected.has_config && <button className="btn btn-outline" onClick={() => setModal('config')}>Конфиг и QR</button>}
              </div>
              {!selected.has_config && <p className="workspace-caption">Конфиг импортированного клиента хранится на его устройстве.</p>}
            </aside>
          )}
        </div>
      </div>
      {selected && modal === 'limits' && <ClientLimitsModal client={selected} onClose={() => setModal(null)}
        onSaved={updated => {
          setClients(current => current?.map(c => c.id === updated.id ? { ...c, ...updated } : c) ?? null);
          setModal(null);
        }} />}
      {selected && modal === 'stats' && <StatsModal client={selected} protocolType={selected.protocol_type} onClose={() => setModal(null)} />}
      {selected && modal === 'config' && <ClientModal client={selected} protocolType={selected.protocol_type} onClose={() => setModal(null)} />}
    </>
  );
}
