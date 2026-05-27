let draggedTask = null;
let selectedDateCell = null;
// Кэш задач для редактирования
window.taskCache = {};

/**
 * Возвращает цвет бейджа в зависимости от приоритета
 */
function getPriorityColor(priority) {
    const colors = {
        'low': 'success',
        'medium': 'warning',
        'high': 'danger',
        'very_high': 'dark'
    };
    return colors[priority] || 'secondary';
}

/**
 * Возвращает данные задачи из кэша
 */
function getTaskData(taskId) {
    const task = window.taskCache[taskId];
    if (!task) {
        console.error('Задача не найдена в кэше:', taskId);
        return null;
    }
    return task;
}

/**
 * Форматирует дату в русском стиле: "23 Мая 2025, понедельник"
 */
function formatDateToRussian(dateStr) {
    const date = new Date(dateStr);
    const options = { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' };
    return new Intl.DateTimeFormat('ru-RU', options).format(date);
}

/**
 * Загружает информацию о выбранном дне: задачи, события, советы
 */
function loadDayInfo(dateStr) {
    const selectedDateEl = document.getElementById('selected-date');
    selectedDateEl.textContent = formatDateToRussian(dateStr);
    selectedDateEl.dataset.date = dateStr;

    const dayInfo = document.getElementById('day-info');
    const dayDetails = document.getElementById('day-details');

    // Убираем подсветку с предыдущего выбранного дня
    if (selectedDateCell) {
        selectedDateCell.classList.remove('bg-info', 'text-white');
    }

    // Находим ячейку дня по data-date (точное совпадение)
    const targetCell = document.querySelector(`.day-cell[data-date="${dateStr}"]`);

    // Подсвечиваем выбранный день (если это не "сегодня")
    if (targetCell && !targetCell.classList.contains('is_today')) {
        targetCell.classList.add('bg-info', 'text-white');
        selectedDateCell = targetCell;
    }

    // Показываем блок
    dayInfo.style.display = 'block';
    dayDetails.innerHTML = '<div class="text-muted">Загрузка...</div>';

    fetch(`/todo/api/day-info/${dateStr}/`)
        .then(response => {
            if (!response.ok) throw new Error('Сетевая ошибка');
            return response.json();
        })
        .then(data => {
            let html = '';

            // === Повторяющиеся события (праздники) ===
            if (data.recurring_events && data.recurring_events.length > 0) {
                html += `<h6><i class="bi bi-calendar-event"></i> Праздники и события</h6>
                         <ul class="list-group mb-3">`;

                data.recurring_events.forEach(ev => {
                    const descriptionHtml = ev.description
                        ? `<div class="text-muted small mt-1">${ev.description}</div>`
                        : '';

                    html += `
                        <li class="list-group-item" id="event-${ev.id}" data-event-id="${ev.id}">
                            <div class="row g-2 align-items-center">
                                <div class="col-md-12">
                                    <b>${ev.title}</b>
                                    ${ev.event_type ? `<small class="text-muted"> (${ev.event_type})</small>` : ''}
                                    ${descriptionHtml}
                                </div>
                                <div class="col-md-3">
                                    <span class="badge bg-primary">Праздник</span>
                                </div>
                                <div class="col-md-2">
                                    <button class="btn btn-sm btn-outline-primary" onclick="editEvent(${ev.id}, '${dateStr}')">
                                        <i class="bi bi-pencil"></i> Изменить
                                    </button>
                                </div>
                                <div class="col-md-2">
                                    <button class="btn btn-sm btn-outline-danger" onclick="deleteEvent(${ev.id}, '${dateStr}')">
                                        <i class="bi bi-trash"></i> Удалить
                                    </button>
                                </div>
                            </div>
                        </li>
                    `;
                });
                html += `</ul><hr>`;
            }

            // === Праздники (из API дня) ===
            if (data.holidays && data.holidays.length > 0) {
                html += '<div class="mb-3"><strong>🎉 Народные праздники:</strong><ul class="mb-0">';
                data.holidays.forEach(h => {
                    html += `<li>${h.icon} ${h.name}</li>`;
                });
                html += '</ul></div>';
            }

            // === Лунная фаза ===
            if (data.lunar_phase) {
                html += `<div class="mb-3"><strong>🌙 Луна:</strong> ${data.lunar_phase}</div>`;
            }

            // === Советы ===
            if (data.advice_list && data.advice_list.length > 0) {
                html += '<div class="alert alert-info p-2 mb-3"><strong>💡 Советы:</strong><ul class="mb-0">';
                data.advice_list.forEach(item => {
                    html += `<li>${item.text}</li>`;
                });
                html += '</ul></div>';
            }

            // === Задачи ===
            if (data.tasks && data.tasks.length > 0) {
                html += `<h6><i class="bi bi-check2-square"></i> Задачи</h6>
                         <ul class="list-group mb-3">`;

                data.tasks.forEach(task => {
                    const priority = task.priority;
                    const status = task.status;
                    const start_time = task.start_date ? new Date(task.start_date).toLocaleTimeString('ru-RU', {
                        hour: '2-digit', minute: '2-digit'
                    }).slice(0, 5) : '09:00';
                    const end_time = task.end_date ? new Date(task.end_date).toLocaleTimeString('ru-RU', {
                        hour: '2-digit', minute: '2-digit'
                    }).slice(0, 5) : '18:00';

                    const descriptionHtml = task.description
                        ? `<div class="text-muted small mt-1">${task.description}</div>`
                        : '';

                    html += `
                        <li class="list-group-item" id="task-${task.id}" data-task-id="${task.id}">
                            <div class="row g-2 align-items-center">
                                <div class="col-md-12">
                                    <b draggable="true"
                                       ondragstart="dragStart(event, ${task.id}, '${dateStr}')">
                                        ${task.title}
                                    </b>
                                    ${task.category_name ? `<small class="text-muted"> (${task.category_name})</small>` : ''}
                                    ${descriptionHtml}
                                </div>
                                <div class="col-md-3">
                                    <span class="badge bg-secondary">${status}</span>
                                </div>
                                <div class="col-md-3">
                                    <span class="badge bg-${getPriorityColor(task.priority)}">${priority}</span>
                                </div>
                                <div class="col-md-2">
                                    ⏰ ${start_time}
                                </div>
                                <div class="col-md-2">
                                    ➡️ ${end_time}
                                </div>
                                <div class="col-md-2 d-flex gap-1">
                                    <button class="btn btn-sm btn-outline-primary" onclick="editTask(${task.id}, '${dateStr}')">
                                        <i class="bi bi-pencil"></i> Изменить
                                    </button>
                                    <button class="btn btn-sm btn-outline-danger" onclick="deleteTask(${task.id}, '${dateStr}')">
                                        <i class="bi bi-trash"></i> Удалить
                                    </button>
                                </div>
                            </div>
                        </li>
                    `;
                });
                html += `</ul><hr>`;
            } else {
                html += `<p class="text-muted">Нет задач на этот день.</p>`;
            }

            // === Кнопки добавления ===
            html += `
                <button class="btn btn-success btn-sm mb-2" onclick="showAddEventForm('${dateStr}')">
                    <i class="bi bi-calendar-plus"></i> Добавить праздник
                </button>
                <button class="btn btn-primary btn-sm" onclick="showAddTaskForm('${dateStr}')">
                    <i class="bi bi-plus"></i> Добавить задачу
                </button>
            `;

            dayDetails.innerHTML = html;

            // === Сохраняем задачи в кэш для редактирования и drag-n-drop ===
            window.taskCache = {};
            data.tasks.forEach(task => {
                window.taskCache[task.id] = {
                    ...task,
                    description: task.description || ''
                };
            });
        })
        .catch(err => {
            console.error('Ошибка загрузки информации о дне:', err);
            dayDetails.innerHTML = '<div class="text-danger">Ошибка загрузки данных</div>';
        });
}

/**
 * Показать форму добавления задачи
 */
function showAddTaskForm(dateStr) {
    const dayDetails = document.getElementById('day-details');
    const formId = `add-task-form-${dateStr}`;

    if (document.getElementById(formId)) return;

    const formHtml = `
        <div class="card p-3 mb-3" id="${formId}">
            <h6><i class="bi bi-journal-plus"></i> Новая задача</h6>
            <form onsubmit="return false;">
                <div class="mb-3">
                    <label for="quick-title-${dateStr}" class="form-label">Название</label>
                    <input type="text" id="quick-title-${dateStr}" class="form-control" required>
                </div>
                <div class="mb-3">
                    <label for="quick-description-${dateStr}" class="form-label">Описание</label>
                    <textarea id="quick-description-${dateStr}" class="form-control" rows="2"></textarea>
                </div>
                <div class="mb-3">
                    <label for="quick-category-name-${dateStr}" class="form-label">Категория</label>
                    <input type="text"
                           id="quick-category-name-${dateStr}"
                           class="form-control"
                           placeholder="Начните вводить..."
                           autocomplete="off">
                    <input type="hidden" id="quick-category-id-${dateStr}" value="">
                </div>
                <div class="row mb-3">
                    <div class="col-md-6">
                        <label for="quick-priority-${dateStr}" class="form-label">Приоритет</label>
                        <select id="quick-priority-${dateStr}" class="form-control">
                            <option value="low">Низкий</option>
                            <option value="medium" selected>Средний</option>
                            <option value="high">Высокий</option>
                            <option value="very_high">Очень высокий</option>
                        </select>
                    </div>
                    <div class="col-md-6">
                        <label for="quick-status-${dateStr}" class="form-label">Статус</label>
                        <select id="quick-status-${dateStr}" class="form-control">
                            <option value="pending">Ожидает</option>
                            <option value="in_progress" selected>В процессе</option>
                            <option value="completed">Завершена</option>
                            <option value="cancelled">Отменена</option>
                        </select>
                    </div>
                </div>
                <div class="row mb-3">
                    <div class="col-md-6">
                        <label for="quick-start-time-${dateStr}" class="form-label">Время начала</label>
                        <input type="time" id="quick-start-time-${dateStr}" class="form-control" value="09:00">
                    </div>
                    <div class="col-md-6">
                        <label for="quick-end-time-${dateStr}" class="form-label">Время окончания</label>
                        <input type="time" id="quick-end-time-${dateStr}" class="form-control" value="18:00">
                    </div>
                </div>
                <div class="d-flex gap-2">
                    <button class="btn btn-primary btn-sm" onclick="submitQuickTask('${dateStr}')">Создать</button>
                    <button class="btn btn-secondary btn-sm" onclick="hideAddTaskForm('${dateStr}')">Отмена</button>
                </div>
            </form>
        </div>
    `;

    dayDetails.insertAdjacentHTML('beforeend', formHtml);

    initAutocomplete(
        `quick-category-name-${dateStr}`,
        `quick-category-id-${dateStr}`,
        '/todo/autocomplete/category/'
    );

    document.getElementById(`quick-title-${dateStr}`).focus();
}

/**
 * Отправить быструю задачу
 */
function submitQuickTask(dateStr) {
    const title = document.getElementById(`quick-title-${dateStr}`).value.trim();
    const description = document.getElementById(`quick-description-${dateStr}`).value.trim();
    const categoryName = document.getElementById(`quick-category-name-${dateStr}`).value.trim();
    const categoryId = document.getElementById(`quick-category-id-${dateStr}`).value;
    const priority = document.getElementById(`quick-priority-${dateStr}`).value;
    const status = document.getElementById(`quick-status-${dateStr}`).value;
    const startTime = document.getElementById(`quick-start-time-${dateStr}`).value || '09:00';
    const endTime = document.getElementById(`quick-end-time-${dateStr}`).value || '18:00';

    if (!title) {
        alert('Введите название задачи');
        return;
    }

    const [year, month, day] = dateStr.split('-');
    const formattedDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const start_datetime = `${formattedDate}T${startTime}:00`;
    const end_datetime = `${formattedDate}T${endTime}:00`;

    createTask(
        {
            title,
            description,
            category_id: categoryId || null,
            category_name: !categoryId ? categoryName : null,
            priority,
            status,
            start_date: start_datetime,
            end_date: end_datetime
        },
        () => {
            alert('Задача создана!');
            hideAddTaskForm(dateStr);
            loadDayInfo(dateStr);
            refreshCalendar();
        },
        (msg) => alert('Ошибка: ' + msg)
    );
}

/**
 * Скрыть форму
 */
function hideAddTaskForm(dateStr) {
    const form = document.getElementById(`add-task-form-${dateStr}`);
    if (form) form.remove();
}

/**
 * Показать форму добавления праздника
 */
function showAddEventForm(dateStr) {
    const dayDetails = document.getElementById('day-details');
    const formId = `add-event-form-${dateStr}`;

    if (document.getElementById(formId)) return;

    const formHtml = `
        <div class="card p-3 mb-3" id="${formId}">
            <h6><i class="bi bi-calendar-plus"></i> Новый праздник</h6>
            <form onsubmit="return false;">
                <div class="mb-3">
                    <label for="event-title-${dateStr}" class="form-label">Название</label>
                    <input type="text" id="event-title-${dateStr}" class="form-control" required>
                </div>
                <div class="mb-3">
                    <label for="event-desc-${dateStr}" class="form-label">Описание</label>
                    <textarea id="event-desc-${dateStr}" class="form-control" rows="2"></textarea>
                </div>
                <div class="mb-3">
                    <label for="event-type-${dateStr}" class="form-label">Тип события</label>
                    <input type="text" id="event-type-${dateStr}" class="form-control" placeholder="Например: Государственный, Религиозный" required>
                </div>
                <div class="mb-3">
                    <label for="event-date-${dateStr}" class="form-label">Дата события</label>
                    <input type="date" id="event-date-${dateStr}" class="form-control" value="${dateStr}" required>
                </div>
                <div class="d-flex gap-2">
                    <button class="btn btn-primary btn-sm" onclick="submitEventForm('${dateStr}')">Создать</button>
                    <button class="btn btn-secondary btn-sm" onclick="hideAddEventForm('${dateStr}')">Отмена</button>
                </div>
            </form>
        </div>
    `;

    dayDetails.insertAdjacentHTML('beforeend', formHtml);

    // === ИНИЦИАЛИЗАЦИЯ АВТОДОПОЛНЕНИЯ ДЛЯ ТИПА ===
    initAutocomplete(
        `event-type-${dateStr}`,
        null,
        '/todo/autocomplete/event-type/'
    );

    document.getElementById(`event-title-${dateStr}`).focus();
}

/**
 * Скрыть форму добавления события
 */
function hideAddEventForm(dateStr) {
    const form = document.getElementById(`add-event-form-${dateStr}`);
    if (form) form.remove();
}

/**
 * Отправить форму события
 */
function submitEventForm(dateStr) {
    const [year, month, day] = dateStr.split('-');
    const title = document.getElementById(`event-title-${dateStr}`).value.trim();
    const description = document.getElementById(`event-desc-${dateStr}`).value.trim();
    const event_type = document.getElementById(`event-type-${dateStr}`).value.trim();
    const event_date = document.getElementById(`event-date-${dateStr}`).value;
    const [e_year, e_month, e_day] = event_date.split('-');

    if (!title || !event_type) {
        alert('Введите название и тип события');
        return;
    }

    createEvent(
        {
            title,
            description,
            event_type,
            day: parseInt(e_day),
            month: parseInt(e_month)
        },
        () => {
            alert('✅ Праздник добавлен!');
            hideAddEventForm(dateStr);
            loadDayInfo(dateStr);
            refreshCalendar();
        },
        (msg) => alert('❌ Ошибка: ' + msg)
    );
}

/**
 * Обновить календарь (перерисовать)
 */
function refreshCalendar() {
    const year = new URLSearchParams(window.location.search).get('year') || new Date().getFullYear();
    const month = new URLSearchParams(window.location.search).get('month') || (new Date().getMonth() + 1);
    fetch(`/todo/calendar/?year=${year}&month=${month}`)
        .then(r => r.text())
        .then(html => {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            const newContent = doc.querySelector('#calendar-container').innerHTML;
            document.getElementById('calendar-container').innerHTML = newContent;
            rebindEvents(); // Перепривязываем события
        })
        .catch(err => console.error('Ошибка обновления календаря:', err));
}

/**
 * Обновить календарь
 */
function updateCalendar() {
    const yearSelect = document.getElementById('year-select');
    const monthSelect = document.getElementById('month-select');

    const year = yearSelect.value;
    const month = monthSelect.value;

    // Обновляем URL
    const newUrl = `${window.location.pathname}?year=${year}&month=${month}`;
    window.history.pushState({ year, month }, '', newUrl);

    // Обновляем календарь
    refreshCalendar();

    // ✅ При необходимости расширяем year_range
    const minYear = parseInt(yearSelect.options[0].value);
    const maxYear = parseInt(yearSelect.options[yearSelect.options.length - 1].value);

    if (year < minYear || year > maxYear) {
        // Перезагружаем страницу — чтобы Django обновил year_range
        window.location.href = newUrl;
    }
}

/**
 * Перепривязать события после обновления DOM
 */
function rebindEvents() {
    // === 1. Кнопка "Сегодня" ===
    const todayBtn = document.getElementById('today-btn');
    if (todayBtn) {
        todayBtn.onclick = null; // Очищаем, чтобы избежать дублирования
        todayBtn.addEventListener('click', goToToday);
    }

    // === 2. Кнопки "Назад" и "Вперёд" ===
    const prevBtn = document.getElementById('prev-month');
    const nextBtn = document.getElementById('next-month');

    if (prevBtn) {
        prevBtn.onclick = null;
        prevBtn.addEventListener('click', goToPrevMonth);
    }

    if (nextBtn) {
        nextBtn.onclick = null;
        nextBtn.addEventListener('click', goToNextMonth);
    }

    // === 3. Селекты года и месяца ===
    const yearSelect = document.getElementById('year-select');
    const monthSelect = document.getElementById('month-select');

    if (yearSelect) {
        yearSelect.onchange = null;
        yearSelect.addEventListener('change', updateCalendar);
    }

    if (monthSelect) {
        monthSelect.onchange = null;
        monthSelect.addEventListener('change', updateCalendar);
    }

    // === 4. Ячейки дней ===
    document.querySelectorAll('.day-cell').forEach(cell => {
        const dateStr = cell.dataset.date;

        // Удаляем старые обработчики
        const newCell = cell.cloneNode(true);
        cell.replaceWith(newCell);

        // Назначаем новые
        newCell.onclick = () => loadDayInfo(dateStr);
        newCell.ondragover = allowDrop;
        newCell.ondrop = (e) => dropOnDate(e, dateStr);
    });

    // === 5. Подсветка "сегодня" (опционально) ===
    // Если нужно — можно добавить подсветку через JS
}

/**
 * Перейти к предыдущему месяцу
 */
function goToPrevMonth() {
    const yearSelect = document.getElementById('year-select');
    const monthSelect = document.getElementById('month-select');

    let year = parseInt(yearSelect.value);
    let month = parseInt(monthSelect.value);

    if (month === 1) {
        year -= 1;
        month = 12;
    } else {
        month -= 1;
    }

    yearSelect.value = year;
    monthSelect.value = month;

    // Обновляем селекты и календарь
    updateCalendar();
}

/**
 * Перейти к следующему месяцу
 */
function goToNextMonth() {
    const yearSelect = document.getElementById('year-select');
    const monthSelect = document.getElementById('month-select');

    let year = parseInt(yearSelect.value);
    let month = parseInt(monthSelect.value);

    if (month === 12) {
        year += 1;
        month = 1;
    } else {
        month += 1;
    }

    yearSelect.value = year;
    monthSelect.value = month;

    updateCalendar();
}

/**
 * Перейти к сегодня
 */
function goToToday() {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth() + 1; // 1–12
    const day = String(today.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    // Обновляем селекты
    const yearSelect = document.getElementById('year-select');
    const monthSelect = document.getElementById('month-select');

    yearSelect.value = year;
    monthSelect.value = month;

    // Обновляем URL
    const newUrl = `${window.location.pathname}?year=${year}&month=${month}`;
    window.history.pushState({ year, month }, '', newUrl);

    // Перезагружаем календарь
    refreshCalendar();

    // ✅ Откладываем loadDayInfo — после обновления DOM
    setTimeout(() => {
        loadDayInfo(dateStr);
    }, 100);
}
// Обработчик кнопки "Сегодня"
document.addEventListener('DOMContentLoaded', () => {
    // Привязываем только кнопку "Сегодня" — она в статичной части
    const todayBtn = document.getElementById('today-btn');
    if (todayBtn) {
        todayBtn.addEventListener('click', goToToday);
    }

    // Запускаем загрузку календаря
    refreshCalendar();
});

// === Drag & Drop ===

/**
 * Начало перетаскивания задачи
 */
function dragStart(event, taskId, dateStr) {
    draggedTask = { taskId, dateStr }; // Сохраняем ID и исходную дату
    event.dataTransfer.setData('text/plain', taskId); // Для совместимости
    event.dataTransfer.effectAllowed = 'move';
}

/**
 * Разрешить сброс
 */
function allowDrop(event) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
}

/**
 * Сброс задачи на ячейку даты
 */
function dropOnDate(event, targetDateStr) {
    event.preventDefault();

    if (!draggedTask) return;

    const { taskId, dateStr: sourceDateStr } = draggedTask;
    const task = window.taskCache[taskId];

    if (!task) {
        alert('Задача не найдена');
        draggedTask = null;
        return;
    }

    // Берём время из кэша
    const start_time = task.start_date ? new Date(task.start_date).toTimeString().slice(0, 5) : '09:00';
    const end_time = task.end_date ? new Date(task.end_date).toTimeString().slice(0, 5) : '18:00';

    const new_start_datetime = `${targetDateStr}T${start_time}:00`;
    const new_end_datetime = `${targetDateStr}T${end_time}:00`;

    fetch(`/todo/api/tasks/${taskId}/update/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCSRFToken()
        },
        body: JSON.stringify({
            title: task.title,  // ✅ Добавлено: обязательно передаём название
            description: task.description || '',
            status: task.status,
            priority: task.priority,
            category_id: task.category_id || null,
            start_date: new_start_datetime,
            end_date: new_end_datetime
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            // Обновляем кэш
            window.taskCache[taskId].start_date = new_start_datetime;
            window.taskCache[taskId].end_date = new_end_datetime;

            // Перезагружаем дни
            if (sourceDateStr === document.getElementById('selected-date')?.dataset.date) {
                loadDayInfo(sourceDateStr);
                refreshCalendar();
            }
            if (targetDateStr === document.getElementById('selected-date')?.dataset.date) {
                loadDayInfo(targetDateStr);
                refreshCalendar();
            }
            alert('Задача перенесена!');
        } else {
            alert('Ошибка: ' + data.message);
        }
    })
    .catch(err => {
        console.error('Ошибка:', err);
        alert('Не удалось перенести');
    });

    draggedTask = null;
}

// === Редактирование задачи ===

/**
 * Открыть форму редактирования задачи (встроенная форма)
 */
function editTask(taskId, dateStr) {
    const task = getTaskData(taskId);
    if (!task) return;

    const taskElement = document.getElementById(`task-${taskId}`);
    if (!taskElement) return;

    // Проверим, не открыта ли уже форма
    const existingForm = document.getElementById(`edit-form-${taskId}`);
    if (existingForm) return;

    const start = task.start_date ? new Date(task.start_date) : null;
    const end = task.end_date ? new Date(task.end_date) : null;

    const start_date = start ? start.toISOString().split('T')[0] : dateStr;
    const start_time = start ? start.toTimeString().slice(0, 5) : '09:00';
    const end_date = end ? end.toISOString().split('T')[0] : '';
    const end_time = end ? end.toTimeString().slice(0, 5) : '18:00';

    const formHtml = `
        <div class="card p-3 mt-2" id="edit-form-${taskId}">
            <h6><i class="bi bi-pencil"></i> Редактировать задачу</h6>
            <div class="mb-3">
                <label class="form-label">Название</label>
                <input type="text" id="edit-title-${taskId}" class="form-control" value="${task.title}" required>
            </div>
            <div class="mb-3">
                <label class="form-label">Описание</label>
                <textarea id="edit-desc-${taskId}" class="form-control" rows="2">${task.description || ''}</textarea>
            </div>
            <div class="mb-3">
                <label class="form-label">Категория</label>
                <input type="text" id="edit-category-name-${taskId}" class="form-control" value="${task.category_name || ''}" placeholder="Начните вводить...">
                <input type="hidden" id="edit-category-id-${taskId}" value="${task.category_id || ''}">
            </div>
            <div class="row mb-3">
                <div class="col-md-6">
                    <label class="form-label">Приоритет</label>
                    <select id="edit-priority-${taskId}" class="form-control">
                        <option value="low" ${task.priority === 'low' ? 'selected' : ''}>Низкий</option>
                        <option value="medium" ${task.priority === 'medium' ? 'selected' : ''}>Средний</option>
                        <option value="high" ${task.priority === 'high' ? 'selected' : ''}>Высокий</option>
                        <option value="very_high" ${task.priority === 'very_high' ? 'selected' : ''}>Очень высокий</option>
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Статус</label>
                    <select id="edit-status-${taskId}" class="form-control">
                        <option value="pending" ${task.status === 'pending' ? 'selected' : ''}>Ожидает</option>
                        <option value="in_progress" ${task.status === 'in_progress' ? 'selected' : ''}>В процессе</option>
                        <option value="completed" ${task.status === 'completed' ? 'selected' : ''}>Завершена</option>
                        <option value="cancelled" ${task.status === 'cancelled' ? 'selected' : ''}>Отменена</option>
                    </select>
                </div>
            </div>
            <div class="row mb-3">
                <div class="col-md-6">
                    <label class="form-label">Дата начала</label>
                    <input type="date" id="edit-start-date-${taskId}" class="form-control" value="${start_date}">
                </div>
                <div class="col-md-6">
                    <label class="form-label">Время начала</label>
                    <input type="time" id="edit-start-time-${taskId}" class="form-control" value="${start_time}">
                </div>
            </div>
            <div class="row mb-3">
                <div class="col-md-6">
                    <label class="form-label">Дата окончания</label>
                    <input type="date" id="edit-end-date-${taskId}" class="form-control" value="${end_date}">
                </div>
                <div class="col-md-6">
                    <label class="form-label">Время окончания</label>
                    <input type="time" id="edit-end-time-${taskId}" class="form-control" value="${end_time}">
                </div>
            </div>
            <div class="d-flex gap-2">
                <button class="btn btn-primary btn-sm" onclick="saveTaskEdit(${taskId}, '${dateStr}')">Сохранить</button>
                <button class="btn btn-secondary btn-sm" onclick="cancelEditTask(${taskId})">Отмена</button>
            </div>
        </div>
    `;

    taskElement.insertAdjacentHTML('afterend', formHtml);

    // Инициализация автодополнения
    initAutocomplete(
        `edit-category-name-${taskId}`,
        `edit-category-id-${taskId}`,
        '/todo/autocomplete/category/'
    );
}

/**
 * Отменить редактирование задачи
 */
function cancelEditTask(taskId) {
    const form = document.getElementById(`edit-form-${taskId}`);
    if (form) form.remove();
}

/**
 * Сохранить изменения задачи
 */
function saveTaskEdit(taskId, dateStr) {
    const title = document.getElementById(`edit-title-${taskId}`).value.trim();
    const description = document.getElementById(`edit-desc-${taskId}`).value.trim();
    const status = document.getElementById(`edit-status-${taskId}`).value;
    const priority = document.getElementById(`edit-priority-${taskId}`).value;
    const start_date = document.getElementById(`edit-start-date-${taskId}`).value;
    const start_time = document.getElementById(`edit-start-time-${taskId}`).value || '09:00';
    const end_date = document.getElementById(`edit-end-date-${taskId}`).value;
    const end_time = document.getElementById(`edit-end-time-${taskId}`).value || '18:00';

    const start_datetime = start_date ? `${start_date}T${start_time}:00` : null;
    const end_datetime = end_date ? `${end_date}T${end_time}:00` : null;

    updateTask(
        taskId,
        {
            title,
            description,
            status,
            priority,
            start_date: start_datetime,
            end_date: end_datetime
        },
        () => {
            alert('✅ Задача обновлена');
            loadDayInfo(dateStr);
        },
        (msg) => alert('❌ Ошибка: ' + msg)
    );
}

/**
 * Удалить задачу
 */
function deleteTask(taskId, dateStr) {
    deleteTaskAPI(
        taskId,
        () => {
            alert('✅ Задача удалена');
            loadDayInfo(dateStr);
            refreshCalendar();
        },
        (msg) => alert('❌ Ошибка: ' + msg)
    );
}

// === Редактирование события ===

/**
 * Открыть форму редактирования события (встроенная)
 */
function editEvent(eventId, dateStr) {
    const eventElement = document.getElementById(`event-${eventId}`);
    if (!eventElement) return;

    const existingForm = document.getElementById(`edit-event-form-${eventId}`);
    if (existingForm) return;

    // Загружаем данные события
    fetch(`/todo/api/event/${eventId}/`)
        .then(response => response.json())
        .then(data => {
            if (data.status === 'error') {
                alert('Ошибка: ' + data.message);
                return;
            }

            const ev = data;

            const formHtml = `
                <div class="card p-3 mt-2" id="edit-event-form-${eventId}">
                    <h6><i class="bi bi-pencil"></i> Редактировать праздник</h6>
                    <div class="mb-3">
                        <label class="form-label">Название</label>
                        <input type="text" id="edit-event-title-${eventId}" class="form-control" value="${ev.title}" required>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Описание</label>
                        <textarea id="edit-event-desc-${eventId}" class="form-control" rows="2">${ev.description || ''}</textarea>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Тип</label>
                        <input type="text" id="edit-event-type-${eventId}" class="form-control" value="${ev.event_type}" required>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Дата</label>
                        <input type="date" id="edit-event-date-${eventId}" class="form-control" value="${dateStr}" required>
                    </div>
                    <div class="d-flex gap-2">
                        <button class="btn btn-primary btn-sm" onclick="saveEventEdit(${eventId}, '${dateStr}')">Сохранить</button>
                        <button class="btn btn-secondary btn-sm" onclick="cancelEditEvent(${eventId})">Отмена</button>
                    </div>
                </div>
            `;

            eventElement.insertAdjacentHTML('afterend', formHtml);

            // Инициализация автодополнения
            initAutocomplete(
                `edit-event-type-${eventId}`,
                null,
                '/todo/autocomplete/event-type/'
            );
        })
        .catch(err => {
            console.error('Ошибка:', err);
            alert('❌ Не удалось загрузить событие');
        });
}

/**
 * Отменить редактирование события
 */
function cancelEditEvent(eventId) {
    const form = document.getElementById(`edit-event-form-${eventId}`);
    if (form) form.remove();
}
/**
 * Сохранить изменения события
 */
function saveEventEdit(eventId, dateStr) {
    const title = document.getElementById(`edit-event-title-${eventId}`).value.trim();
    const description = document.getElementById(`edit-event-desc-${eventId}`).value.trim();
    const event_type = document.getElementById(`edit-event-type-${eventId}`).value.trim();
    const event_date = document.getElementById(`edit-event-date-${eventId}`).value;
    const [year, month, day] = event_date.split('-').map(Number);

    if (!title || !event_type) {
        alert('Введите название и тип');
        return;
    }

    updateEvent(
        eventId,
        {
            title,
            description,
            event_type,
            day,
            month
        },
        () => {
            alert('✅ Событие обновлено');
            loadDayInfo(dateStr);
            refreshCalendar();
        },
        (msg) => alert('❌ Ошибка: ' + msg)
    );
}

/**
 * Удалить событие
 */
function deleteEvent(eventId, dateStr) {
    deleteEventAPI(
        eventId,
        () => {
            alert('✅ Событие удалено');
            loadDayInfo(dateStr);
            refreshCalendar();
        },
        (msg) => alert('❌ Ошибка: ' + msg)
    );
}