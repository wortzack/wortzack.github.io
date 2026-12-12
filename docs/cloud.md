# Вход через Google, синхронизация, счётчик «онлайн»

## Прогресс

Статистика хранится в `localStorage` (в Claude-артефакте в его базе). После входа через Google («Настройки» → «Аккаунт») прогресс синхронизируется через Firebase: проект `wortzack`, Firestore, коллекция `data/users/{uid}`; правила пускают только владельца. У каждой записи есть время изменения `u`, при расхождении побеждает более поздняя. Исключение — избранное, отмеченное без входа (поле `g`): при входе оно объединяется с избранным аккаунта, а не заменяет его. Firebase SDK грузится с `gstatic.com` только после входа или при открытии настроек.

Чтобы вход работал на новом домене, его нужно добавить в Firebase → Authentication → Settings → Authorized domains. Если у браузерного ключа Firebase в Google Cloud (APIs & Services → Credentials → Application restrictions → HTTP referrers) стоит ограничение по сайтам, в списке должны быть оба адреса:

- `https://wortzack.github.io/*` — сам сайт;
- `https://wortzack.firebaseapp.com/*` — страница входа `/__/auth/handler` и её iframe лежат на домене Firebase и обращаются к Google с этим же ключом со своим referrer. Без этого адреса окно входа открывается, но показывает «The requested action is invalid», а запрос `identitytoolkit…/getProjectConfig` отвечает 403.

Для разработки на своём компьютере добавьте ещё `http://localhost:*` (и список разрешённых доменов в Firebase → Authentication → Settings уже содержит `localhost`).

Перенос между браузером и установленным приложением (на iPhone у них разное хранилище) и между устройствами: «Настройки» → «Данные», «Скопировать» / «Вставить» или «Сохранить файл» / «Открыть файл».

## Сколько человек онлайн

Все, в том числе гости, видят в шапке зелёный кружок с числом людей онлайн, и все в нём учитываются. Пока страница открыта и на экране, устройство раз в минуту обновляет отметку `presence/{id}` = `{ t: время сервера }`: вошедший под своим uid (через SDK), гость под случайным id устройства `g_` + 20 букв и цифр (в `localStorage`, запрос к REST API Firestore). Онлайн — отметки моложе 2,5 минуты, число берётся одним запросом подсчёта (`runAggregationQuery`). Когда страницу скрывают, закрывают или пользователь выходит, отметка удаляется. Имён и почты в ней нет.

Правило для коллекции (Firestore → Rules, рядом с правилом для `data/users`):

```
match /presence/{id} {
  allow read: if true;
  // only the server time; a signed-in user under their uid, a guest under "g_" + 20 letters or digits
  allow create, update: if request.resource.data.keys().hasOnly(['t'])
    && request.resource.data.t == request.time
    && ((request.auth != null && request.auth.uid == id) || id.matches('g_[A-Za-z0-9]{20}'));
  allow delete: if (request.auth != null && request.auth.uid == id) || id.matches('g_[A-Za-z0-9]{20}');
}
```

Отметку гостя может поставить кто угодно, так что число можно накрутить; ничего, кроме счётчика, это не задевает.
