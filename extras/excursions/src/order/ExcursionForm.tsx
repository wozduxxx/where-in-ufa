"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, MIN_ORDER, quote, rub, services } from "@content/services";
import { placeBySlug } from "@/lib/content";
import styles from "./ExcursionForm.module.css";

const DRAFT_KEY = "ufa.orderDraft.v1";
const ROUTE_KEY = "ufa.route.v1";
const MINE_KEY = "ufa.myOrders.v1";

type Draft = {
  idempotencyKey: string;
  services: string[];
  people: number;
  wishDate: string;
  wishTime: "утро" | "день" | "вечер" | "любое";
  name: string;
  contact: string;
  comment: string;
  route: string[];
  consent: boolean;
};

const blank = (): Draft => ({
  idempotencyKey: crypto.randomUUID(),
  services: [],
  people: 2,
  wishDate: "",
  wishTime: "любое",
  name: "",
  contact: "",
  comment: "",
  route: [],
  consent: false,
});

type SendState = { kind: "idle" } | { kind: "sending" } | { kind: "error"; message: string; field?: string; retryable: boolean };

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function ExcursionForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [restored, setRestored] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [send, setSend] = useState<SendState>({ kind: "idle" });
  const [touched, setTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // восстановление черновика и маршрута
  useEffect(() => {
    let d: Draft = blank();
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (saved && typeof saved === "object" && typeof saved.idempotencyKey === "string") {
        d = { ...d, ...saved };
        setRestored(true);
      }
    } catch {
      /* битый черновик — начинаем с чистого */
    }
    const fromQuery = search.get("route")?.split(",").filter((s) => placeBySlug.has(s));
    let fromStore: string[] = [];
    try {
      fromStore = JSON.parse(localStorage.getItem(ROUTE_KEY) || "[]");
    } catch {}
    const route = (fromQuery?.length ? fromQuery : d.route.length ? d.route : fromStore).filter((s) => placeBySlug.has(s)).slice(0, 12);
    d.route = route;
    if (fromQuery?.length && !d.services.includes("route")) d.services = [...d.services, "route"];
    const pre = search.get("service");
    if (pre && services.some((s) => s.id === pre) && !d.services.includes(pre)) d.services = [...d.services, pre];
    setDraft(d);
  }, [search]);

  // автосохранение черновика (без фото: файлы в localStorage не кладём)
  useEffect(() => {
    if (!draft) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {}
    }, 300);
    return () => clearTimeout(t);
  }, [draft]);

  const q = useMemo(
    () => (draft ? quote({ services: draft.services, people: draft.people, places: draft.route.length }) : null),
    [draft],
  );

  if (!draft || !q) return <div className={styles.skeleton} aria-busy="true" />;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const toggleService = (id: string) =>
    set("services", draft.services.includes(id) ? draft.services.filter((s) => s !== id) : [...draft.services, id]);

  const fieldErrors: Record<string, string> = {};
  if (draft.name.trim().length < 2) fieldErrors.name = "Как к вам обращаться?";
  if (draft.contact.trim().length < 5) fieldErrors.contact = "Телефон, Telegram или почта — чтобы гид мог ответить";
  if (!draft.consent) fieldErrors.consent = "Нужно согласие на обработку данных";
  if (draft.wishDate && draft.wishDate < todayIso()) fieldErrors.wishDate = "Дата уже прошла";
  const blocking = [...q.errors, ...Object.values(fieldErrors)];

  const addPhotos = (list: FileList | null) => {
    if (!list) return;
    setPhotoError(null);
    const next = [...photos];
    for (const f of Array.from(list)) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) {
        setPhotoError("Можно JPEG, PNG или WebP");
        continue;
      }
      if (f.size > MAX_PHOTO_BYTES) {
        setPhotoError(`«${f.name}» больше 6 МБ`);
        continue;
      }
      if (next.length >= MAX_PHOTOS) {
        setPhotoError(`Не больше ${MAX_PHOTOS} фото`);
        break;
      }
      next.push(f);
    }
    setPhotos(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (blocking.length) {
      formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      return;
    }
    setSend({ kind: "sending" });
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({
        idempotencyKey: draft.idempotencyKey,
        name: draft.name,
        contact: draft.contact,
        people: draft.people,
        wishDate: draft.wishDate,
        wishTime: draft.wishTime,
        comment: draft.comment,
        services: draft.services,
        route: draft.route,
        consent: draft.consent,
      }),
    );
    for (const p of photos) body.append("photos", p, p.name);
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      const res = await fetch("/api/orders", { method: "POST", body, signal: ctrl.signal });
      clearTimeout(timer);
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSend({ kind: "error", message: out.error ?? "Сервер не принял заявку", field: out.field, retryable: res.status >= 500 || res.status === 429 });
        return;
      }
      try {
        const mine = JSON.parse(localStorage.getItem(MINE_KEY) || "[]");
        localStorage.setItem(MINE_KEY, JSON.stringify([{ token: out.token, at: Date.now() }, ...mine.filter((m: { token: string }) => m.token !== out.token)].slice(0, 20)));
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      router.push(`/zayavka/${out.token}?new=1`);
    } catch {
      setSend({
        kind: "error",
        message: "Нет связи с сервером. Заявка сохранена в черновике — отправьте ещё раз, дубля не будет.",
        retryable: true,
      });
    }
  };

  const err = (name: string) => (touched && fieldErrors[name] ? fieldErrors[name] : null);

  return (
    <form ref={formRef} className={styles.form} onSubmit={submit} noValidate>
      {restored && (
        <div className={styles.restored} role="status">
          <span>Мы восстановили ваш черновик.</span>
          <button
            type="button"
            onClick={() => {
              setDraft({ ...blank(), route: draft.route });
              setPhotos([]);
              setRestored(false);
            }}
          >
            Начать заново
          </button>
        </div>
      )}

      <fieldset className={styles.block}>
        <legend className={styles.legend}>Что хотите</legend>
        <p className={styles.hint}>Можно выбрать несколько — например, прогулку и фотосъёмку в один день.</p>
        <div className={styles.services}>
          {services.map((s) => {
            const on = draft.services.includes(s.id);
            const disabled = s.needsRoute && draft.route.length === 0;
            return (
              <label key={s.id} className={styles.service} data-on={on} data-disabled={disabled}>
                <input type="checkbox" checked={on} onChange={() => toggleService(s.id)} disabled={disabled && !on} />
                <span className={styles.serviceHead}>
                  <span className={styles.serviceTitle}>{s.title}</span>
                  <span className={styles.servicePrice}>
                    {s.perPerson ? `${rub(s.base)} + ${rub(s.perPerson)} с человека` : `${rub(s.base)} за выезд`}
                    {s.perPlace ? ` + ${rub(s.perPlace)} за место` : ""}
                  </span>
                </span>
                <span className={styles.serviceText}>{s.description}</span>
                <span className={styles.serviceMeta}>
                  {s.duration} · до {s.maxPeople} человек
                  {disabled ? " · сначала соберите маршрут на карте" : ""}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className={styles.block}>
        <legend className={styles.legend}>Маршрут</legend>
        {draft.route.length ? (
          <ol className={styles.route}>
            {draft.route.map((s) => (
              <li key={s}>
                {placeBySlug.get(s)?.short}
                <button type="button" aria-label={`Убрать «${placeBySlug.get(s)?.short}»`} onClick={() => set("route", draft.route.filter((x) => x !== s))}>
                  ✕
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.hint}>Мест пока нет. Добавьте их на карте кнопкой «Добавить в маршрут» или оставьте выбор гиду.</p>
        )}
        <Link href="/" className={styles.inlineLink}>Выбрать места на карте</Link>
      </fieldset>

      <fieldset className={styles.block}>
        <legend className={styles.legend}>Когда и сколько</legend>
        <div className={styles.row}>
          <div className={styles.field}>
            <span className={styles.label} id="people-l">Человек</span>
            <div className={styles.stepper} role="group" aria-labelledby="people-l">
              <button type="button" onClick={() => set("people", Math.max(1, draft.people - 1))} aria-label="Меньше">−</button>
              <output aria-live="polite">{draft.people}</output>
              <button type="button" onClick={() => set("people", Math.min(30, draft.people + 1))} aria-label="Больше">+</button>
            </div>
          </div>
          <label className={styles.field}>
            <span className={styles.label}>Желаемая дата</span>
            <input
              type="date"
              min={todayIso()}
              value={draft.wishDate}
              onChange={(e) => set("wishDate", e.target.value)}
              aria-invalid={Boolean(err("wishDate"))}
            />
            {err("wishDate") && <span className={styles.error}>{err("wishDate")}</span>}
          </label>
        </div>
        <div className={styles.chips} role="radiogroup" aria-label="Время дня">
          {(["утро", "день", "вечер", "любое"] as const).map((t) => (
            <label key={t} className={styles.chip} data-on={draft.wishTime === t}>
              <input type="radio" name="time" checked={draft.wishTime === t} onChange={() => set("wishTime", t)} />
              {t === "любое" ? "Любое время" : t[0].toUpperCase() + t.slice(1)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className={styles.block}>
        <legend className={styles.legend}>Как с вами связаться</legend>
        <label className={styles.field}>
          <span className={styles.label}>Имя</span>
          <input autoComplete="name" value={draft.name} onChange={(e) => set("name", e.target.value)} maxLength={80} aria-invalid={Boolean(err("name"))} />
          {err("name") && <span className={styles.error}>{err("name")}</span>}
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Телефон, Telegram или почта</span>
          <input autoComplete="tel" inputMode="text" value={draft.contact} onChange={(e) => set("contact", e.target.value)} maxLength={120} aria-invalid={Boolean(err("contact"))} />
          {err("contact") && <span className={styles.error}>{err("contact")}</span>}
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Пожелания</span>
          <textarea rows={3} value={draft.comment} onChange={(e) => set("comment", e.target.value)} maxLength={1000} placeholder="Например: с нами ребёнок 7 лет, хотим закончить у Белой на закате" />
        </label>
        <div className={styles.field}>
          <span className={styles.label}>Фото-референсы (необязательно)</span>
          <span className={styles.hint}>Кадры, которые хочется повторить на фотопрогулке. До {MAX_PHOTOS} фото, JPEG/PNG/WebP, до 6 МБ. Видит только гид.</span>
          <div className={styles.photos}>
            {photos.map((p, i) => (
              <PhotoThumb key={i} file={p} onRemove={() => setPhotos(photos.filter((_, j) => j !== i))} />
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className={styles.addPhoto}>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => addPhotos(e.target.files)} />
                <span aria-hidden>+</span>
                <span className="visually-hidden">Добавить фото</span>
              </label>
            )}
          </div>
          {photoError && <span className={styles.error}>{photoError}</span>}
          {photos.length > 0 && <span className={styles.hint}>Фото не сохраняются в черновике — если закроете страницу, добавьте их снова.</span>}
        </div>
        <label className={styles.consent}>
          <input type="checkbox" checked={draft.consent} onChange={(e) => set("consent", e.target.checked)} aria-invalid={Boolean(err("consent"))} />
          <span>
            Согласен(на) на обработку имени и контакта для ответа на заявку — <Link href="/privacy">политика конфиденциальности</Link>
          </span>
        </label>
        {err("consent") && <span className={styles.error}>{err("consent")}</span>}
      </fieldset>

      {q.total > 0 && (
        <div className={styles.miniBar} aria-hidden>
          <span>
            <small>Предварительно</small>
            <b>{rub(q.total)}</b>
          </span>
          <a href="#summary" tabIndex={-1}>К отправке</a>
        </div>
      )}

      <section id="summary" className={styles.summary} aria-live="polite" aria-label="Расчёт стоимости">
        <h2 className={styles.summaryTitle}>Предварительно</h2>
        {q.lines.length === 0 ? (
          <p className={styles.hint}>Выберите услугу — здесь появится расчёт.</p>
        ) : (
          <>
            <ul className={styles.lines}>
              {q.lines.map((l) => (
                <li key={l.id}>
                  <span>
                    {l.title}
                    <small>{l.parts}</small>
                  </span>
                  <b>{rub(l.amount)}</b>
                </li>
              ))}
            </ul>
            {q.minApplied && <p className={styles.min}>Минимальная сумма заявки — {rub(MIN_ORDER)}.</p>}
            <p className={styles.total}>
              <span>Итого</span>
              <b>{rub(q.total)}</b>
            </p>
            <p className={styles.hint}>Это ориентир. Гид подтвердит цену и время, ответ появится на странице заявки.</p>
          </>
        )}
        {touched && q.errors.length > 0 && <p className={styles.error}>{q.errors[0]}</p>}

        {send.kind === "error" && (
          <div className={styles.sendError} role="alert">
            <p>{send.message}</p>
          </div>
        )}
        <button type="submit" className={styles.submit} disabled={send.kind === "sending"}>
          {send.kind === "sending" ? "Отправляем…" : send.kind === "error" && send.retryable ? "Отправить ещё раз" : "Отправить заявку"}
        </button>
      </section>
    </form>
  );
}

function PhotoThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <span className={styles.thumb}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={file.name} />}
      <button type="button" onClick={onRemove} aria-label={`Убрать фото ${file.name}`}>✕</button>
    </span>
  );
}
