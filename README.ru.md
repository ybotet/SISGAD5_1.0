# SISGAD5 — Информационно-консультативная система для управления и поддержки Дирекции № 5

> Система управления циклом технической жалобы в Дирекции по обслуживанию правительства № 5 (DAG5) ETECSA, на основе микросервисной архитектуры с интегрированным прогнозным компонентом.

---

## 1. Общее описание

SISGAD5 — информационная система для оперативного управления Дирекцией № 5 (DAG5) ETECSA (Куба). Заменяет устаревшую систему на Microsoft Access и цифровизирует полный цикл технической жалобы: от первичного звонка абонента до закрытия и завершения работы.

Система интегрирует три возможности:

- **A. Оперативное транзакционное управление**: микросервисы с ACID и конкурентностью.
- **B. Визуализация для принятия решений**: интерактивные дашборды.
- **C. Прогнозирование для предупреждения**: предиктивное моделирование с семью моделями машинного обучения.

Полный транзакционный цикл: **Жалоба → Тестирование → Назначение → Работа → Разрешение → Закрытие → Завершение**.

---

## 2. Архитектура

Пять микросервисов, каждый — единственный владелец своей базы данных PostgreSQL:

| Сервис | Порт | Технология | База данных | Ответственность |
|--------|------|------------|-------------|-----------------|
| `api-gateway` | 5000 | Node.js + Express + http-proxy-middleware | — | Единая точка входа, валидация JWT, распространение claims |
| `users-service` | 5001 | Node.js + Express + Sequelize | `bd_users` | Аутентификация, RBAC |
| `backend-mp` | 5002 | Node.js + Express + Sequelize + Zod | `bd_mp` | Цикл жалобы, назначения, работы, аудит |
| `backend-materiales-go` | 5003 | Go + gorilla/mux + GORM | `bd_materiales` | Инвентарь, расход, декларации «без материалов» |
| `frontend` | 5004 | React 18 + Vite + TypeScript + Tailwind | — | Интерфейс пользователя и дашборды |
| `prediction-service` | 5005 | Python 3.11+ + FastAPI + scikit-learn | `bd_predictions` | Семь прогнозных моделей |

Инфраструктура: PostgreSQL 17+ (порт 5432, четыре базы данных), Redis 7+ (порт 6379, кэш ответов API Gateway).

---

## 3. Машина состояний

Файл: `backend-mp/src/features/queja/queja.states.js`.

Состояния (7): **Открыта, Протестирована, Назначена, Ожидание, Решена, Закрыта, Завершена**.

Разрешённые переходы (9):

| Текущее состояние | Переход | Событие |
|-------------------|---------|---------|
| Открыта | → Протестирована | `crear_prueba` |
| Протестирована | → Назначена | `crear_asignacion` |
| Протестирована | → Решена | `prueba_resolutiva` |
| Ожидание | → Протестирована | `reprobar` |
| Ожидание | → Назначена | `reasignar` |
| Назначена | → Решена | `resolver_completado` |
| Назначена | → Ожидание | `resolver_pendiente` |
| Решена | → Закрыта | `cerrar` |
| Закрыта | → Завершена | `completar` |

Запрещённые переходы: Назначена → Закрыта, Протестирована → Ожидание, Ожидание → Ожидание.

Экспортируемые функции: `validateStateTransition(estadoActual, estadoDestino)`, `getTransicionesPermitidas(estadoActual)`.

Универсального эндпоинта смены состояния не существует. Каждый переход выполняется через эндпоинт своего события.

---

## 4. Основной поток

1. `POST /api/mp/queja` — создать жалобу (начальное состояние: **Открыта**).
2. `POST /api/mp/prueba` — зарегистрировать диагностический тест. Если ключ теста не является отложенным (`es_pendiente = false`), выполняется двойной переход: **Открыта → Протестирована → Решена** в одной транзакции, с двумя записями в `tb_auditoria`, разделяющими `id_prueba`. Если ключ отложенный, только **Открыта → Протестирована**.
3. `POST /api/mp/asignacion` — создать назначение с автоматической генерацией работы в состоянии ABIERTO. Жалоба переходит в **Назначена**. Всё в одной транзакции.
4. `PATCH /api/mp/trabajo/:id/resolver` — разрешить работу. Работа закрывается ключом закрытия; жалоба переходит в **Решена** (если `es_pendiente = false`) или в **Ожидание** (если `es_pendiente = true`).
5. `PATCH /api/mp/queja/:id/cerrar` — закрыть жалобу (только из **Решена**). Требуется ключ закрытия из классификатора «cierre» или `RESUELTO`.
6. `PATCH /api/mp/queja/:id/completar` — завершить жалобу (из **Закрыта**). Проверяется у Materials, зарегистрирован ли расход материалов или объявлено «без материалов». Переход в **Завершена**.
7. `PATCH /api/mp/queja/completar-por-trabajo/:id_trabajo` — callback от Materials для завершения жалобы.

---

## 5. Основные эндпоинты

### MP Service (`/api/mp`)

| Метод | Путь | Описание |
|-------|------|----------|
| `GET` | `/queja` | Список жалоб |
| `POST` | `/queja` | Создать жалобу |
| `POST` | `/prueba` | Зарегистрировать тест |
| `POST` | `/asignacion` | Создать назначение |
| `GET` | `/asignacion` | Список назначений |
| `GET` | `/asignacion/:id` | Получить назначение |
| `DELETE` | `/asignacion/:id` | Удалить назначение |
| `PATCH` | `/trabajo/:id/resolver` | Разрешить работу |
| `GET` | `/trabajo/:id` | Получить работу |
| `PATCH` | `/queja/:id/cerrar` | Закрыть жалобу |
| `PATCH` | `/queja/:id/completar` | Завершить жалобу |
| `PATCH` | `/queja/completar-por-trabajo/:id_trabajo` | Callback от Materials |

### Materials Service (`/api/materiales`)

| Метод | Путь | Описание |
|-------|------|----------|
| `GET` | `/asignaciones?trabajo_id={id}` | Список назначений по работе |
| `POST` | `/consumos` | Зарегистрировать расход |
| `GET` | `/consumos/trabajo/{id}` | Запрос расходов по работе |
| `POST` | `/trabajos/{id}/sin-materiales` | Объявить «без материалов» |
| `GET` | `/trabajos/sin-materiales` | Запрос деклараций по работам |

### Prediction Service (`/api/predictions`)

| Метод | Путь | Описание |
|-------|------|----------|
| `GET` | `/health` | Health check |
| `GET` | `/modelos` | Список моделей |
| `GET` | `/demanda-materiales` | Спрос на материалы (Prophet) |
| `GET` | `/demanda-materiales-arima` | Спрос на материалы (ARIMA) |
| `GET` | `/tiempo-resolucion/{queja_id}` | Время разрешения |
| `GET` | `/prioridad-queja/{queja_id}` | Приоритет жалобы |
| `GET` | `/fallos-infraestructura` | Отказы инфраструктуры (XGBoost) |
| `GET` | `/fallos-infraestructura-rf` | Отказы инфраструктуры (Random Forest) |
| `GET` | `/anomalias-consumo` | Аномалии расхода |

---

## 6. Прогностические модели

Семь моделей:

| # | Модель | Алгоритм | Метрика | Результат |
|---|--------|----------|---------|-----------|
| 1 | Спрос на материалы | Prophet | MAPE = 11,47 % (порог < 15 %) | PASS |
| 2 | Спрос на материалы (контраст) | ARIMA(1,1,1)(1,1,1,12) | MAPE = 17,92 % (порог < 15 %) | FAIL |
| 3 | Время разрешения | XGBoost Regressor | MAE % = 16,46 % (порог < 20 %) | PASS |
| 4 | Аномалии расхода | Isolation Forest | Precision = 52,33 % (порог > 85 %) | FAIL |
| 5 | Приоритет жалоб | Random Forest Classifier | Accuracy = 99,25 % (порог > 80 %) | PASS |
| 6 | Отказы инфраструктуры | XGBoost Classifier | Recall = 67,26 % (порог > 75 %) | FAIL |
| 7 | Отказы инфраструктуры (контраст) | Random Forest Classifier | Recall = 61,50 % (порог > 75 %) | FAIL |

Результаты в `prediction-service/results/predictive_validation_results.json` и `predictive_validation_summary.md`. Артефакты `.joblib` в `prediction-service/models/`.

---

## 7. Тесты

- `backend-mp`: 101 тестов в 9 наборах, все проходят. Включая `queja-estados.test.js` (41 тест машины состояний), `asignacion-trabajo.test.js` (7 тестов), `cierreSaga.test.js` (6 тестов), `historial.test.js` (9 тестов), `security.test.js` (10), `auth.test.js` (10), `auditoria.test.js` (10), `queja.test.js` (2), `linea.test.js` (6).
- `backend-materiales-go`: 5 юнит-тестов HTTP-клиента.

Команды:
```bash
cd backend-mp && npm test
cd backend-materiales-go && go test ./...
```

---

## 8. Как запустить систему

```bash
docker-compose up
```

Порты: 5000 (Gateway), 5001 (Users), 5002 (MP), 5003 (Materials), 5004 (Frontend), 5005 (Prediction).

Переменные окружения: `JWT_SECRET`, `GATEWAY_URL`, `SERVICE_JWT_SECRET`, `MATERIALES_SERVICE_URL`, `DATABASE_URL` (по сервису).

Требования: Docker Engine 24+, 8 ГБ ОЗУ, 20 ГБ диска.

---

## 9. Как обучить модели

```bash
cd prediction-service && python scripts/train_*.py
```

Скрипт `scripts/run_predictive_validation.py` выполняет семь обучений и генерирует файлы результатов.

---

## 10. Безопасность

- JWT с валидацией при запуске (сервис падает при отсутствии `JWT_SECRET`, без фоллбэков).
- RBAC с гранулярными разрешениями (`quejas.crear`, `asignaciones.crear`, `trabajos.actualizar`, `quejas.cerrar`, `quejas.completar` и др.).
- CORS с белым списком источников.
- Изоляция портов: сервис материалов (5003) доступен только через API Gateway в production.
- Системные ключи (`ABIERTO`, `RESUELTO`, `PEND`) защищены от редактирования/удаления.
- Удаление с защитой: нельзя удалить жалобу в состоянии Назначена или Закрыта, а также работу в состоянии ABIERTO или RESUELTO.
- Валидация дат: `fechaFin >= fechaInicio` в резолвере.

---

## 11. Аудит

- Таблица `tb_auditoria` с полями `entidad`, `id_entidad`, `accion`, `desde_estado`, `hacia_estado`, `usuario_id`, `detalle`, `ip`, `created_at`.
- `HistorialService` восстанавливает полную временную шкалу из `tb_auditoria` с join к тестам и работам.
- Каждый переход состояния жалобы и работы аудируется внутри транзакции.
- Миграция `20261212000000-add-check-estado-tb-queja.js` добавляет CHECK к `tb_queja.estado` с семью допустимыми значениями.

---

## 12. Структура репозитория

```
sisgad5/
├── backend-mp/              # MP Service (Node.js)
├── backend-materiales-go/   # Materials Service (Go)
├── prediction-service/      # Prediction Service (Python)
├── users-service/           # Users Service (Node.js)
├── api-gateway/             # API Gateway (Node.js)
├── frontend/                # Frontend (React + Vite)
├── diagrams/                # Диаграммы Mermaid и PlantUML
├── results/                 # Результаты валидации
├── models/                  # Артефакты .joblib
├── README.md                # README на испанском
├── README.ru.md             # README на русском
├── docker-compose.yml       # Оркестрация Docker
└── .env.example             # Переменные окружения
```

---

## 13. Последние изменения

Резюме того, что реализовано на данном этапе:

- **Каноническая машина состояний**: таблица 7 состояний и 9 переходов в `queja.states.js`. Универсальных переходов не существует; каждый выполняется через свой эндпоинт.
- **Двойной переход при регистрации теста**: `POST /api/prueba` выполняет `Открыта → Протестирована → Решена` в одной транзакции, когда ключ не отложенный.
- **Callback Materials → MP**: Go уведомляет Gateway для завершения жалобы при регистрации расхода или декларации «без материалов». Поле `id_queja` передаётся как неперсистентное (`gorm:"-"`).
- **Семь прогнозных моделей**: Prophet, ARIMA, XGBoost Regressor, Isolation Forest, Random Forest Classifier (приоритет), XGBoost Classifier, Random Forest Classifier (отказы). Три PASS, четыре FAIL.
- **101 тест в backend-mp** (9 наборов) + 5 в Go, все проходят.
- **Полный аудит**: каждый переход состояния записывается в `tb_auditoria` внутри транзакции. `HistorialService` восстанавливает временную шкалу.
- **Усиление**: системные ключи защищены, удаление с защитой по состоянию, валидация дат (`fechaFin >= fechaInicio`), устранение ненужных `validate: false`, CHECK БД для семи допустимых состояний, RBAC, CORS с белым списком, JWT без фоллбэков.
EOF