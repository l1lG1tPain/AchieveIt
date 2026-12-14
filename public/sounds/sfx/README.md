# Звуки событий AchieveIt

Источник: [uisfx](https://github.com/romainsimon/uisfx) (npm `uisfx` 0.4.0). Аудио — **CC0 1.0**, можно использовать коммерчески без указания автора.

Стили: `soft` (по умолчанию), `arcade`, `glass`, `minimal`. Прослушать — `AchieveIt-design/sounds-preview.html`.

Звуки конца таймера и перерыва (`bell`, `gong`, `soft` в `public/sounds/`) остаются прежними.

| Событие | Когда | Исходный звук uisfx |
|---|---|---|
| `create` | Создана задача / встреча / напоминание | `send` |
| `done` | Задача выполнена («Готово!») | `complete` |
| `undo` | Отмена выполнения (кнопка «Отменить» в тосте) | `undo` |
| `level` | Новый уровень | `level-up` |
| `rank` | Новый ранг или дивизион акулы | `achievement` |
| `title` | Получено звание (бронза → алмаз) | `badge` |
| `bonus` | Бонус цикла: день закрыт, неделя, спринт, месяц | `bonus` |
| `streak` | Серия продлена / множитель серии вырос | `streak` |
| `unlock` | Разблокировано (неоновая иконка на ранге «Молот») | `unlock` |
| `delete` | Удаление задачи / награды / уведомления | `delete` |
| `start` | Старт фокус-таймера | `start` |
| `pause` | Пауза таймера | `pause` |
| `resume` | Продолжить после паузы | `play` |
| `addtime` | +5 / +10 / +15 мин, «Сдвинуть дедлайн» | `forward` |
| `overtime` | Таймер дошёл до нуля → перелимит | `checkpoint` |
| `fail` | «Не получилось» подтверждено | `cancel` |
| `move` | Перенос на завтра / автоперенос в 00:00 | `skip-next` |
| `tick` | Подзадача отмечена | `check` |
| `untick` | Подзадача снята | `uncheck` |
| `break` | Старт перерыва | `sleep` |
| `breakEnd` | Конец перерыва | `wake` |
| `remind` | Напоминание, встреча через 10 мин | `notification` |
| `inbox` | Новое уведомление в центре уведомлений | `receive` |
| `readAll` | «Прочитать все» / смахивание | `swipe` |
| `warning` | Серия под угрозой, «не влезет», перегруз дня | `warning` |
| `info` | Инфо-тост (перенос задач и т.п.) | `info` |
| `rewardAdd` | Добавлена своя награда | `coupon` |
| `rewardClaim` | Награда куплена за монеты | `purchase` |
| `blocked` | Не хватает монет / лимит 20 задач с XP | `blocked` |
| `sprint` | Создан спринт | `progress-step` |
| `aiAccept` | Принята ИИ-подсказка | `snap` |
| `select` | Выбор чипса / сложности / даты | `select` |
| `toggleOn` | Переключатель включён | `toggle-on` |
| `toggleOff` | Переключатель выключен | `toggle-off` |
| `open` | Открыта шторка | `open` |
| `close` | Закрыта шторка | `close` |
| `dragStart` | Начало перетаскивания в календаре | `drag-start` |
| `drop` | Задача брошена на новый день | `drop` |
| `success` | Импорт / экспорт / сохранение прошли | `success` |
| `error` | Ошибка синхронизации или импорта | `error` |
| `login` | Вход в аккаунт / синхронизация | `connect` |
| `logout` | Выход из аккаунта | `disconnect` |

Ещё 8 стилей (zen, dreamy, organic, scifi, rubber, cinematic, studio, mechanical): `npm pack uisfx`, папка `sounds/`.
