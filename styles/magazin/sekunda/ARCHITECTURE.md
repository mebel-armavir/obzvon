# Магазин «Секунда»: как устроен и что подключить для настоящей работы

## Что работает уже сейчас (без сервера)

Сайт статический (GitHub Pages). Вся логика — в `js/shop.js`, данные — в `js/data.js`.
Состояние покупателя хранится в браузере (`localStorage`, ключ `sekunda.shop.v1`):

| Функция | Как работает в демо |
|---|---|
| Каталог, фильтры (цена, бренд, цвет, механизм, безель, браслет), сортировка | полностью, фильтры попадают в адрес страницы — ссылкой можно поделиться |
| Поиск (шапка и каталог) | по названию, цвету, механизму, браслету, характеристикам; понимает «до 25 000», «автомат», «синий» |
| Страница товара | галерея (миниатюры, свайп, увеличение под курсором, полный экран), характеристики, вкладки |
| Корзина | количество (не больше остатка), удаление с «Вернуть», выбор доставки, итог |
| Избранное, сравнение (до 4 моделей, «только различия») | полностью |
| Оформление заказа | проверка полей, маска телефона, доставка/оплата, «купить в один клик»; заказ получает номер `SK-ГГММДД-NNNN` |
| Личный кабинет | вход по телефону и коду (в демо код показывается на экране), профиль, мои заказы |
| Отслеживание | по номеру заказа и телефону; в демо статус сам двигается каждые 2 минуты |
| Отзывы | форма с оценкой; в демо отзыв виден только автору с пометкой «на модерации» |

**Чего в демо нет и быть не может без сервера:** приём денег, SMS, письма, общий для всех покупателей список заказов,
настоящие статусы доставки, проверенные отзывы, актуальные остатки.

## Переключение на сервер

В `js/data.js` указать адрес API:

```js
api: "https://api.ваш-домен.ru/v1"
```

После этого `shop.js` использует `RemoteAPI` вместо `LocalAPI` — интерфейс сайта не меняется.
Сервер должен реализовать эндпоинты ниже (JSON, авторизация — httpOnly-cookie сессии, CORS для домена сайта).

### API

| Метод | Путь | Тело / параметры | Ответ |
|---|---|---|---|
| GET | `/products` | `?q=&min=&max=&color=&mech=…` (необязательно) | список товаров в формате `CATALOG.products` (сайт пока берёт товары из `data.js`: его можно выгружать из базы при каждом изменении ассортимента; живые остатки сервер проверяет при оформлении) |
| POST | `/orders` | `{items:[{id,qty}], contact:{name,phone,email}, delivery:{id,address}, payment:{id}, comment}` | `{number, statusStep, statusList, total, payment_url?}` |
| GET | `/orders/track` | `?number=&phone=` | заказ или 404 |
| GET | `/me/orders` | — (сессия) | список заказов покупателя |
| POST | `/auth/code` | `{phone}` | `{ok:true}` — отправляет SMS с кодом |
| POST | `/auth/verify` | `{phone, code}` | профиль `{phone,name,email}`, ставит cookie |
| PATCH | `/me` | `{name, email}` | профиль |
| POST | `/auth/logout` | — | `{ok:true}` |
| GET | `/reviews` | `?product=` | одобренные отзывы `[{pid,name,rating,text,date,verified}]` |
| POST | `/reviews` | `{pid, rating, name, text}` | отзыв со статусом `moderation` |
| POST | `/subscribe` | `{email}` | `{ok:true}` |
| POST | `/payments/webhook` | уведомление платёжного сервиса | 200 — меняет статус оплаты заказа |

**Важно:** сервер сам пересчитывает цены и сумму заказа по своей базе — цене из браузера доверять нельзя.

### База данных (PostgreSQL)

```sql
create table products (
  id text primary key, slug text unique, name text, brand text, line text,
  price integer not null,            -- в рублях
  color text, color_hex text, mechanism text, bezel text, bracelet text,
  short text, description text, specs jsonb, warranty text,
  stock integer not null default 0, is_new boolean default false, rank integer, active boolean default true
);
create table product_images (product_id text references products, view text, url text, sort integer);
create table customers (id serial primary key, phone text unique not null, name text, email text, created_at timestamptz default now());
create table auth_codes (phone text, code_hash text, expires_at timestamptz, attempts integer default 0);
create table orders (
  id serial primary key, number text unique not null, customer_id integer references customers,
  name text, phone text, email text,
  delivery_id text, delivery_price integer, address jsonb, payment_id text,
  payment_status text default 'awaiting',        -- awaiting | paid | refunded | on_delivery
  status text default 'new',                      -- new | confirmed | packed | shipped | delivered | cancelled
  tracking_number text,                           -- номер отправления СДЭК
  goods_total integer, total integer, comment text, created_at timestamptz default now()
);
create table order_items (order_id integer references orders, product_id text, name text, price integer, qty integer);
create table order_events (order_id integer references orders, status text, note text, created_at timestamptz default now());
create table reviews (id serial primary key, product_id text, customer_id integer, order_id integer,
  name text, rating smallint check (rating between 1 and 5), text text,
  status text default 'moderation', verified boolean default false, created_at timestamptz default now());
create table subscribers (email text primary key, created_at timestamptz default now());
```

### Что нужно подключить (сервисы и договоры)

1. **Хостинг API** — любой VPS или облако (Node.js/NestJS, Python/FastAPI, PHP/Laravel) + PostgreSQL, HTTPS-домен.
2. **Онлайн-оплата** — договор с платёжным сервисом: ЮKassa, CloudPayments, Т-Банк, Робокасса.
   Сервер создаёт платёж и отдаёт `payment_url`; сайт переадресует покупателя на страницу банка.
   Данные карт сайт не видит и не хранит. Статус оплаты приходит на `/payments/webhook`.
3. **Онлайн-касса (54-ФЗ)** — чек покупателю: обычно входит в платёжный сервис (ЮKassa, CloudPayments) или отдельно (АТОЛ Онлайн, OrangeData).
4. **SMS для входа и уведомлений** — SMS.ru, SMSC, SMS Aero (или звонок-код).
5. **Доставка** — API СДЭК: расчёт стоимости (`price: null` в `data.js` → цена с сервера), создание отправления, трек-номер и статусы.
6. **Почта** — письма с подтверждением заказа (Unisender, SendPulse, SMTP хостинга).
7. **Админ-панель / CRM** — где менеджер видит заказы и меняет статусы: готовая (RetailCRM, amoCRM, МойСклад)
   через их API или простая своя админка к этой же базе.
8. **Юридическое** — политика обработки персональных данных (152-ФЗ), публичная оферта, реквизиты продавца в подвале.

### Порядок запуска

1. Поднять API и базу, перенести товары из `data.js` в таблицу `products`, фото — в хранилище.
2. Реализовать эндпоинты из таблицы, подключить SMS и платёжный сервис (сначала в тестовом режиме).
3. Указать `api` в `data.js`, проверить весь путь: каталог → корзина → оформление → оплата → чек → статус в кабинете.
4. Подключить СДЭК и CRM, включить настоящие отзывы (только от покупателей с оплаченным заказом — отметка «Покупка подтверждена»).
5. Заменить демо-плашку, `noindex` и тексты-образцы на настоящие.

## Файлы

- `index.html`, `katalog.html`, `tovar.html`, `korzina.html`, `izbrannoe.html`, `sravnenie.html`, `oformlenie.html`,
  `kabinet.html`, `dostavka.html`, `otzyvy.html` — собираются скриптом `styles/magazin/build_pages.py` (общая шапка, меню, подвал, помощник).
- `css/shop.css` — оформление и анимации; `js/data.js` — товары и настройки; `js/shop.js` — логика и API.
- `js/fx.js` — эффекты движения (прелоадер, прокрутка, курсор, переходы); `js/show.js`, `js/film.js` — витрины главной;
  `js/story.js`, `js/viewer.js`, `js/anchors.js` — история модели, 360°, примерка, гравировка. Серверу они не нужны.
- `img/` — фото часов: рендеры из Blender (`styles/3d/blender/watch_photo.py`), переведённые в WebP скриптом `styles/magazin/webp.py`.
