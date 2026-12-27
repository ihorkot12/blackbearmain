import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { FeeInfo } from '../../api/_shingi/fee';
import { errorText, fmtDate, sg } from './api';
import { BOT_USERNAME, Card, H2, Label, Shell, Spinner, Stepper, TelegramLogin, btnCls, display, inputCls, usePageSetup, useSession } from './ui';

const STEPS = ['Вхід', 'Анкета', 'Бійці', 'Заявка'];

const FEDERATIONS = ['WKO Shinkyokushinkai', 'IKO', 'IFK', 'KWU', 'Kyokushin-kan', 'Інша'];

export default function RegisterPage() {
  usePageSetup('Реєстрація');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { me, error, inTelegram, reload, loginWithWidget } = useSession();
  const editing = params.get('edit') === '1';
  const roleParam = params.get('role') === 'solo' ? 'solo' : params.get('role') === 'coach' ? 'coach' : '';
  const [form, setForm] = useState({
    role: roleParam || 'coach',
    federation: '',
    club: '',
    city: 'Київ',
    coach_full_name: '',
    phone: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  // умови внеску беремо з події: змінив адмін — змінилось і тут
  const [fee, setFee] = useState<FeeInfo | null>(null);
  const [event, setEvent] = useState<any | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    sg<{ event: any | null; fee_info?: FeeInfo | null }>('event/current')
      .then((r) => { setFee(r.event?.fee_info ?? r.fee_info ?? null); setEvent(r.event); setLoaded(true); })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!me?.authenticated) return;
    if (!me.needs_profile && !editing) {
      navigate('/shin-gi/cabinet', { replace: true });
      return;
    }
    const p = me.profile;
    if (p) {
      setForm((f) => ({
        ...f,
        role: roleParam || p.role || f.role,
        federation: p.federation || f.federation,
        club: p.club || f.club,
        city: p.city || f.city,
        coach_full_name: p.coach_full_name || f.coach_full_name,
        phone: p.phone || f.phone,
      }));
    }
  }, [me, navigate, roleParam, editing]);

  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const solo = form.role === 'solo';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (form.coach_full_name.trim().split(/\s+/).length < 2) {
      setFormError('Вкажіть прізвище та ім’я тренера');
      return;
    }
    setSaving(true);
    try {
      await sg('profile', { method: 'PUT', body: { ...form, club: form.club.trim() || (solo ? 'Без клубу' : '') } });
      await reload();
      navigate('/shin-gi/cabinet', { replace: true });
    } catch (err) {
      setFormError(errorText(err));
    }
    setSaving(false);
  };

  if (!me) return <Shell><Spinner /></Shell>;

  if (!me.authenticated) {
    return (
      <Shell>
        <Card className="!p-5 sm:!p-8">
          <Stepper steps={STEPS} current={0} />
          <h1 className={`${display} mt-8 text-[42px] font-bold leading-none sm:text-[68px]`}>
            Заявка на <span className="whitespace-nowrap text-[#e0343f]">SHIN GI</span>
          </h1>
          {loaded && (
            <p className="mt-5 text-[19px] font-semibold text-white">
              {event ? `${fmtDate(event.event_date)}. ${fee?.sentence ?? ''}` : 'Дату наступного спаринг-дня оголосимо в Telegram'}
            </p>
          )}
          <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-[#cfcfca]">
            Спаринг-день у залі-сховищі на Шулявці для дітей і дорослих. Медаль і грамота кожному.
            {event ? ' Увійдіть через Telegram, заповніть коротку анкету й додайте бійців.' : ' Можна зареєструватись уже зараз: підготуєте список бійців, а коли буде дата, бот напише вам.'}
          </p>
          <div className="mt-8">
            {inTelegram && !error ? (
              <p className="text-[#b9b9b4]">Входимо через Telegram…</p>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="border border-[#55554f] p-4 sm:order-2 sm:p-5">
                    <h2 className="text-[17px] font-semibold">Увійти на сайті</h2>
                    <p className="mt-2 text-[15px] leading-relaxed text-[#cfcfca]">
                      Натисніть кнопку й підтвердіть вхід у Telegram. Пароль не потрібен.
                    </p>
                    <div className="mt-4">
                      <TelegramLogin onAuth={loginWithWidget} />
                    </div>
                  </div>
                  <div className="order-first border border-[#C9A227] p-4 sm:order-1 sm:p-5">
                    <h2 className="text-[17px] font-semibold">Через бота, найпростіше з телефона</h2>
                    <p className="mt-2 text-[15px] leading-relaxed text-[#cfcfca]">
                      Натисніть «Start» у боті, потім кнопку під повідомленням. Заявка відкриється просто в Telegram.
                    </p>
                    <a
                      className={`${btnCls()} !bg-[#229ED9] !border-[#229ED9] hover:!bg-[#1b8fc6] mt-4 w-full sm:w-auto`}
                      href={`https://t.me/${BOT_USERNAME}?start=${solo ? 'solo' : 'team'}`}
                    >
                      Відкрити в Telegram
                    </a>
                  </div>
                </div>
                <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#a3a39d]">Кабінет один: зайдете через бота чи на сайті, побачите ту саму заявку.</p>
              </>
            )}
          </div>
          {error && <p className="mt-4 border border-[#A3101A]/60 bg-[#A3101A]/10 p-3 text-[14px] text-[#ff9a9a]">{error}</p>}
          <p className="mt-6 text-[15px] leading-relaxed text-[#a3a39d]">
            Увійшовши, ви погоджуєтесь з <a className="text-[#C9A227] underline" href="/shin-gi/offer">умовами публічної оферти</a>. Немає Telegram? Напишіть організатору{' '}
            <a className="text-[#C9A227] underline" href="https://t.me/ihorkot">@ihorkot</a>, додамо команду вручну.
          </p>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <form onSubmit={save} className="space-y-5">
        {!editing && <Stepper steps={STEPS} current={1} />}
        <Card>
          <H2>Хто ви?</H2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { id: 'coach', title: 'Я тренер', text: 'Подаю команду одним списком' },
              { id: 'solo', title: 'Я боєць', text: 'Реєструю себе або свою дитину' },
            ].map((r) => (
              <button
                type="button"
                key={r.id}
                aria-pressed={form.role === r.id}
                onClick={() => set('role', r.id)}
                className={`border p-4 text-left transition-colors ${
                  form.role === r.id ? 'border-[#C9A227] bg-[#C9A227]/10' : 'border-[#55554f] hover:border-[#8d8d87]'
                }`}
              >
                <span className={`${display} block text-[16px] font-semibold`}>{r.title}</span>
                <span className="mt-1 block text-[15px] text-[#cfcfca]">{r.text}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <H2>Анкета</H2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Label text="Федерація">
              <input className={inputCls} list="shingi-feds" value={form.federation} onChange={(e) => set('federation', e.target.value)} placeholder="Оберіть або впишіть" />
              <datalist id="shingi-feds">{FEDERATIONS.map((f) => <option key={f} value={f} />)}</datalist>
            </Label>
            <Label text={solo ? 'Клуб, якщо є' : 'Клуб'}>
              <input className={inputCls} required={!solo} value={form.club} onChange={(e) => set('club', e.target.value)} />
            </Label>
            <Label text="Місто">
              <input className={inputCls} value={form.city} onChange={(e) => set('city', e.target.value)} />
            </Label>
            <Label text="Телефон" hint="Щоб організатор міг подзвонити">
              <input className={inputCls} inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+380…" />
            </Label>
            <div className="sm:col-span-2">
              <Label
                text={solo ? 'Прізвище та імʼя тренера' : 'Ваше прізвище та імʼя'}
                hint={solo ? 'Тренуєтесь без тренера? Впишіть своє. Вік, вагу й пояс бійця додасте на наступному кроці.' : undefined}
              >
                <input className={inputCls} required value={form.coach_full_name} onChange={(e) => set('coach_full_name', e.target.value)} placeholder="Прізвище Ім’я" />
              </Label>
            </div>
          </div>
          {formError && <p className="mt-4 border border-[#A3101A]/60 bg-[#A3101A]/10 p-3 text-[14px] text-[#ff9a9a]">{formError}</p>}
          <div className="mt-5">
            <button className={btnCls()} disabled={saving} type="submit">{saving ? 'Зберігаємо' : editing ? 'Зберегти' : solo ? 'Далі: дані бійця' : 'Далі: додати бійців'}</button>
            {editing && <a href="/shin-gi/cabinet" className={`${btnCls('ghost')} ml-3`}>Скасувати</a>}
          </div>
        </Card>
      </form>
    </Shell>
  );
}
