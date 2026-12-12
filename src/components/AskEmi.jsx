import { useEffect, useRef, useState } from 'react';
import { Pin, Plus, Sparkles, X } from 'lucide-react';
import '../emi/chat.css';
import '../emi/ui/chart-actions.css';
import './EmiInsights.css';

export default function AskEmi({ dataset, journey, filters }) {
  const dialog = useRef(null);
  const launcher = useRef(null);
  const host = useRef(null);
  const environment = useRef(null);
  const chat = useRef(null);
  const planner = useRef(null);
  const changingMode = useRef(false);
  const [opened, setOpened] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [providers, setProviders] = useState([]);
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [checking, setChecking] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const selected = providers.find(item => item.id === provider);

  useEffect(() => {
    environment.current = { dataset, journey, filters, provider, model, checking };
  }, [dataset, journey, filters, provider, model, checking]);

  useEffect(() => {
    if (!initialized) return;
    let gone = false;
    planner.current = import('../emi/analysis').then(async module => ({
      module, status: await module.getPlannerStatus(),
    }));
    planner.current.then(({ status }) => {
      if (gone) return;
      setProviders(status.providers);
      setProvider(status.defaultProvider || '');
      setChecking(false);
    }, () => {
      if (!gone) setChecking(false);
    });
    return () => { gone = true; };
  }, [initialized]);

  useEffect(() => {
    if (!initialized) return;
    let unmounted = false;
    let root;
    let instance;
    import('../emi/assistant').then(({ assistantPanelHtml, mountAssistant }) => {
      if (unmounted) return;
      root = document.createElement('div');
      root.className = 'ai-panel emi-assistant-body';
      root.innerHTML = assistantPanelHtml();
      host.current.append(root);
      instance = mountAssistant(root, {
        async analyze(input, signal) {
          const module = await import('../emi/analysis');
          const defaultProvider = input.preset || !environment.current.checking
            ? '' : (await planner.current)?.status.defaultProvider || '';
          signal.throwIfAborted();
          const { dataset, journey, filters, provider, model } = environment.current;
          return module.analyze(dataset, journey, filters, { ...input, provider: provider || defaultProvider, model }, signal);
        },
      });
      chat.current = instance;
      if (dialog.current.open) instance.focus();
    }).catch(() => {
      if (!unmounted) host.current.textContent = 'Ask EMI could not load. Reload the dashboard to retry.';
    });
    return () => {
      unmounted = true;
      instance?.destroy();
      root?.remove();
      chat.current = null;
    };
  }, [initialized]);

  useEffect(() => {
    document.body.classList.toggle('emi-assistant-pinned', opened && pinned);
    return () => document.body.classList.remove('emi-assistant-pinned');
  }, [opened, pinned]);

  useEffect(() => {
    function handleShortcut(event) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return;
      if (dialog.current.open) return;
      event.preventDefault();
      launcher.current.click();
    }
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, []);

  function open() {
    setInitialized(true);
    setOpened(true);
    if (pinned) dialog.current.show();
    else dialog.current.showModal();
    chat.current?.focus();
  }

  function changeMode() {
    const panel = dialog.current;
    changingMode.current = true;
    panel.close();
    if (pinned) panel.showModal();
    else panel.show();
    setPinned(!pinned);
    chat.current?.focus();
  }

  function onClose() {
    if (changingMode.current) {
      changingMode.current = false;
      return;
    }
    setOpened(false);
  }

  const scopeLabel = [
    dataset.meta.source,
    filters.platform && filters.platform !== 'ALL' ? filters.platform : 'All OS',
    'IST',
  ].join(' · ');

  return (
    <>
      <button ref={launcher} type="button" className="emi-ask-button" aria-haspopup="dialog" aria-expanded={opened} aria-controls="emi-assistant" onClick={() => {
        if (dialog.current.open) dialog.current.close();
        else open();
      }}>
        <Sparkles size={16} aria-hidden="true" />
        <span>Ask EMI</span>
        <kbd className="emi-ask-kbd" aria-hidden="true">⌘K</kbd>
      </button>
      <dialog ref={dialog} id="emi-assistant" aria-labelledby="emi-assistant-title" className="emi-assistant" onClose={onClose} onKeyDown={event => {
        if (pinned && event.key === 'Escape' && !event.defaultPrevented) dialog.current.close();
      }}>
        <header className="emi-assistant-head">
          <div>
            <h2 id="emi-assistant-title">Ask EMI</h2>
            <p>{scopeLabel}</p>
          </div>
          <button type="button" aria-label="New conversation" title="New conversation" onClick={() => chat.current?.reset()}><Plus size={16} /></button>
          <button type="button" aria-label={pinned ? 'Unpin assistant' : 'Pin assistant beside dashboard'} aria-pressed={pinned} title={pinned ? 'Unpin assistant' : 'Pin assistant beside dashboard'} onClick={changeMode}><Pin size={15} /></button>
          <form method="dialog"><button type="submit" aria-label="Close Ask EMI" title="Close"><X size={17} /></button></form>
        </header>
        <div className="emi-assistant-source">
          {providers.length > 0 && (
            <label>
              <span>Assistant</span>
              <select aria-label="Assistant provider" value={provider} onChange={event => { setProvider(event.target.value); setModel(''); }}>
                <option value="">Quick analyses</option>
                {providers.map(item => <option key={item.id} value={item.id} disabled={!item.available}>{item.name}{item.available ? '' : ' · unavailable'}</option>)}
              </select>
            </label>
          )}
          {selected?.models.length > 1 && (
            <label>
              <span>Model</span>
              <select aria-label="Assistant model" value={model} onChange={event => setModel(event.target.value)}>
                {selected.models.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          )}
          <span role="status" className="emi-assistant-status">
            <span className={`emi-status-dot ${provider ? 'is-ai' : ''}`} aria-hidden="true" />
            {checking ? 'Checking for local AI…' : provider ? 'AI planning active' : 'Built-in question library · Instant'}
          </span>
        </div>
        <div ref={host} className="emi-assistant-host" />
      </dialog>
    </>
  );
}
