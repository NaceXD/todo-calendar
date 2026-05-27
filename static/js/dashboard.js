let taskCache = {};

document.addEventListener('DOMContentLoaded', function () {
    // Инициализация автодополнения
    initAutocomplete('quick-category-name', 'quick-category-id', '/todo/autocomplete/category/');
    initAutocomplete('edit-task-category-name', 'edit-task-category-id', '/todo/autocomplete/category/');
    initAutocomplete('event-type', null, '/todo/autocomplete/event-type/');
    initAutocomplete('edit-event-type', null, '/todo/autocomplete/event-type/');

    // Загрузка кэша задач
    const dataEl = document.getElementById('dashboard-data');
    if (dataEl) {
        try {
            taskCache = JSON.parse(dataEl.textContent);
        } catch (e) {
            console.error('Ошибка парсинга данных задач:', e);
        }
    }

    // Привязка событий
    bindEventListeners();
});

function bindEventListeners() {
    // Сброс форм при открытии модалок
    const addTaskBtn = document.querySelector('[data-bs-toggle="modal"][data-bs-target="#addTaskModal"]');
    if (addTaskBtn) {
        addTaskBtn.addEventListener('click', resetAddTaskForm);
    }

    const addEventBtn = document.querySelector('[data-bs-toggle="modal"][data-bs-target="#addEventModal"]');
    if (addEventBtn) {
        addEventBtn.addEventListener('click', resetAddEventForm);
    }

    // Делегирование для кнопок
    document.addEventListener('click', (e) => {
        if (e.target.matches('[data-action="edit-task"]')) {
            openEditTaskModal(e.target.dataset.taskId);
        }
        if (e.target.matches('[data-action="edit-event"]')) {
            editEvent(e.target.dataset.eventId, e.target.dataset.date);
        }
        if (e.target.matches('[data-action="delete-task"]')) {
            deleteTask(e.target.dataset.taskId, e.target.dataset.date);
        }
        if (e.target.matches('[data-action="delete-event"]')) {
            deleteEvent(e.target.dataset.eventId, e.target.dataset.date);
        }
    });
}

function resetAddTaskForm() {
    document.getElementById('quick-title').value = '';
    document.getElementById('quick-description').value = '';
    document.getElementById('quick-category-name').value = '';
    document.getElementById('quick-category-id').value = '';
    document.getElementById('quick-priority').value = 'medium';
    document.getElementById('quick-status').value = 'in_progress';
    document.getElementById('quick-task-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('quick-start-time').value = '09:00';
    document.getElementById('quick-end-time').value = '18:00';
}

function resetAddEventForm() {
    document.getElementById('event-title').value = '';
    document.getElementById('event-desc').value = '';
    document.getElementById('event-type').value = '';
    document.getElementById('event-date').value = new Date().toISOString().split('T')[0];
}

// === ЗАДАЧИ ===

function submitQuickTask() {
    const title = document.getElementById('quick-title').value.trim();
    if (!title) return alert('Введите название задачи');

    const data = {
        title,
        description: document.getElementById('quick-description').value.trim(),
        category_id: document.getElementById('quick-category-id').value || null,
        category_name: !document.getElementById('quick-category-id').value
            ? document.getElementById('quick-category-name').value.trim()
            : null,
        priority: document.getElementById('quick-priority').value,
        status: document.getElementById('quick-status').value,
        start_date: `${document.getElementById('quick-task-date').value}T${document.getElementById('quick-start-time').value || '09:00'}:00`,
        end_date: `${document.getElementById('quick-task-date').value}T${document.getElementById('quick-end-time').value || '18:00'}:00`,
    };

    createTask(data, () => {
        alert('✅ Задача создана!');
        bootstrap.Modal.getInstance(document.getElementById('addTaskModal')).hide();
        location.reload();
    }, (msg) => alert('❌ Ошибка: ' + msg));
}

function openEditTaskModal(taskId) {
    const task = taskCache[taskId];
    if (task) {
        fillEditTaskModal(task);
    } else {
        fetch(`/todo/api/tasks/${taskId}/`)
            .then(r => r.json())
            .then(({ task }) => {
                taskCache[taskId] = task;
                fillEditTaskModal(task);
            })
            .catch(() => alert('❌ Не удалось загрузить задачу'));
    }
}

function fillEditTaskModal(task) {
    document.getElementById('edit-task-id').value = task.id;
    document.getElementById('edit-task-title').value = task.title;
    document.getElementById('edit-task-desc').value = task.description || '';
    document.getElementById('edit-task-category-name').value = task.category_name || '';
    document.getElementById('edit-task-category-id').value = task.category_id || '';
    document.getElementById('edit-task-priority').value = task.priority;
    document.getElementById('edit-task-status').value = task.status;

    if (task.start_date) {
        const start = new Date(task.start_date);
        document.getElementById('edit-task-start-date').value = start.toISOString().split('T')[0];
        document.getElementById('edit-task-start-time').value = start.toTimeString().slice(0, 5);
    }
    if (task.end_date) {
        const end = new Date(task.end_date);
        document.getElementById('edit-task-end-date').value = end.toISOString().split('T')[0];
        document.getElementById('edit-task-end-time').value = end.toTimeString().slice(0, 5);
    }

    new bootstrap.Modal(document.getElementById('editTaskModal')).show();
}

function saveTaskEdit() {
    const taskId = document.getElementById('edit-task-id').value;
    const title = document.getElementById('edit-task-title').value.trim();
    if (!title) return alert('Введите название');

    const data = {
        title,
        description: document.getElementById('edit-task-desc').value.trim(),
        category_id: document.getElementById('edit-task-category-id').value || null,
        category_name: !document.getElementById('edit-task-category-id').value
            ? document.getElementById('edit-task-category-name').value.trim()
            : null,
        priority: document.getElementById('edit-task-priority').value,
        status: document.getElementById('edit-task-status').value,
        start_date: `${document.getElementById('edit-task-start-date').value}T${document.getElementById('edit-task-start-time').value || '09:00'}:00`,
        end_date: document.getElementById('edit-task-end-date').value
            ? `${document.getElementById('edit-task-end-date').value}T${document.getElementById('edit-task-end-time').value || '18:00'}:00`
            : null,
    };

    updateTask(taskId, data, () => {
        alert('✅ Задача обновлена');
        bootstrap.Modal.getInstance(document.getElementById('editTaskModal')).hide();
        location.reload();
    }, (msg) => alert('❌ Ошибка: ' + msg));
}

// === СОБЫТИЯ ===

function submitEventForm() {
    const title = document.getElementById('event-title').value.trim();
    const event_type = document.getElementById('event-type').value.trim();
    if (!title || !event_type) return alert('Введите название и тип');

    const [year, month, day] = document.getElementById('event-date').value.split('-').map(Number);

    createEvent({
        title,
        description: document.getElementById('event-desc').value.trim(),
        event_type,
        day, month
    }, () => {
        alert('✅ Праздник добавлен!');
        bootstrap.Modal.getInstance(document.getElementById('addEventModal')).hide();
        location.reload();
    }, (msg) => alert('❌ Ошибка: ' + msg));
}

function editEvent(eventId, dateStr) {
    fetch(`/todo/api/event/${eventId}/`)
        .then(r => r.json())
        .then(data => {
            document.getElementById('edit-event-id').value = data.id;
            document.getElementById('edit-event-title').value = data.title;
            document.getElementById('edit-event-desc').value = data.description || '';
            document.getElementById('edit-event-type').value = data.event_type;
            document.getElementById('edit-event-date').value = `${new Date().getFullYear()}-${String(data.month).padStart(2, '0')}-${String(data.day).padStart(2, '0')}`;
            new bootstrap.Modal(document.getElementById('editEventModal')).show();
        })
        .catch(() => alert('❌ Не удалось загрузить событие'));
}

function saveEventEdit() {
    const eventId = document.getElementById('edit-event-id').value;
    const title = document.getElementById('edit-event-title').value.trim();
    const event_type = document.getElementById('edit-event-type').value.trim();
    if (!title || !event_type) return alert('Введите название и тип');

    const [year, month, day] = document.getElementById('edit-event-date').value.split('-').map(Number);

    updateEvent(eventId, { title, description: document.getElementById('edit-event-desc').value.trim(), event_type, day, month }, () => {
        alert('✅ Событие обновлено');
        bootstrap.Modal.getInstance(document.getElementById('editEventModal')).hide();
        location.reload();
    }, (msg) => alert('❌ Ошибка: ' + msg));
}

function deleteTask(taskId, dateStr) {
    deleteTaskAPI(taskId, () => {
        delete taskCache[taskId];
        alert('✅ Задача удалена');
        location.reload();
    }, (msg) => alert('❌ Ошибка: ' + msg));
}

function deleteEvent(eventId, dateStr) {
    deleteEventAPI(eventId, () => {
        alert('✅ Событие удалено');
        location.reload();
    }, (msg) => alert('❌ Ошибка: ' + msg));
}