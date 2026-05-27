/**
 * Получение CSRF-токена из формы
 * @returns {string} Значение CSRF-токена или пустая строка
 */
function getCSRFToken() {
    // Сначала пробуем получить из куки
    const cookieValue = document.cookie.replace(/(?:(?:^|.*;\s*)csrftoken\s*\=\s*([^;]*).*$)|^.*$/, "$1");
    if (cookieValue) return cookieValue;
    
    // Если куки нет, ищем в DOM
    const token = document.querySelector('[name=csrfmiddlewaretoken]');
    return token ? token.value : '';
}

/**
 * Универсальное обновление задачи
 * @param {number} taskId - ID задачи
 * @param {Object} data - Данные для обновления (title, status, priority и т.д.)
 * @param {Function} onSuccess - Callback при успехе
 * @param {Function} onError - Callback при ошибке
 */
async function updateTask(taskId, data, onSuccess, onError) {
    try {
        // Экранируем данные
        const sanitizedData = {
            ...data,
            title: sanitizeHTML(data.title),
            description: sanitizeHTML(data.description)
        };
        
        const response = await fetch(`/todo/api/tasks/${taskId}/update/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCSRFToken()
            },
            body: JSON.stringify(sanitizedData)
        });

        const result = await response.json();

        if (result.status === 'success') {
            onSuccess?.(result);
        } else {
            onError?.(result.message || 'Неизвестная ошибка');
        }
    } catch (err) {
        console.error('Ошибка при обновлении задачи:', err);
        onError?.('Сетевая ошибка');
    }
}

/**
 * Универсальное удаление задачи
 * @param {number} taskId - ID задачи
 * @param {Function} onSuccess - Callback при успехе
 * @param {Function} onError - Callback при ошибке
 */
async function deleteTaskAPI(taskId, onSuccess, onError) {
    if (!confirm('Удалить эту задачу?')) return;

    try {
        const response = await fetch(`/todo/api/tasks/${taskId}/delete/`, {
            method: 'POST',
            headers: {
                'X-CSRFToken': getCSRFToken(),
                'Content-Type': 'application/json'
            }
        });

        const result = await response.json();

        if (result.status === 'success') {
            onSuccess?.(result);
        } else {
            onError?.(result.message || 'Неизвестная ошибка');
        }
    } catch (err) {
        console.error('Ошибка удаления задачи:', err);
        onError?.('Сетевая ошибка');
    }
}

/**
 * Универсальное обновление события
 * @param {number} eventId - ID события
 * @param {Object} data - Данные для обновления
 * @param {Function} onSuccess - Callback при успехе
 * @param {Function} onError - Callback при ошибке
 */
async function updateEvent(eventId, data, onSuccess, onError) {
    try {
        // Экранируем данные
        const sanitizedData = {
            id: eventId,
            title: sanitizeHTML(data.title),
            description: sanitizeHTML(data.description),
            event_type: sanitizeHTML(data.event_type)
        };
        
        const response = await fetch('/todo/api/events/update/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCSRFToken()
            },
            body: JSON.stringify(sanitizedData)
        });

        const result = await response.json();

        if (result.status === 'ok') {
            onSuccess?.(result);
        } else {
            onError?.(result.message || 'Неизвестная ошибка');
        }
    } catch (err) {
        console.error('Ошибка при обновлении события:', err);
        onError?.('Сетевая ошибка');
    }
}

/**
 * Универсальное удаление события
 * @param {number} eventId - ID события
 * @param {Function} onSuccess - Callback при успехе
 * @param {Function} onError - Callback при ошибке
 */
async function deleteEventAPI(eventId, onSuccess, onError) {
    if (!confirm('Удалить это событие?')) return;

    try {
        const response = await fetch('/todo/api/events/delete/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCSRFToken()
            },
            body: JSON.stringify({ id: eventId })
        });

        const result = await response.json();

        if (result.status === 'ok') {
            onSuccess?.(result);
        } else {
            onError?.(result.message || 'Неизвестная ошибка');
        }
    } catch (err) {
        console.error('Ошибка удаления события:', err);
        onError?.('Сетевая ошибка');
    }
}

/**
 * Создание задачи
 * @param {Object} data - Данные задачи
 * @param {Function} onSuccess - Callback при успехе
 * @param {Function} onError - Callback при ошибке
 */
async function createTask(data, onSuccess, onError) {
    try {
        // Экранируем данные
        const sanitizedData = {
            ...data,
            title: sanitizeHTML(data.title),
            description: sanitizeHTML(data.description)
        };
        
        const response = await fetch('/todo/api/tasks/create/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCSRFToken()
            },
            body: JSON.stringify(sanitizedData)
        });

        const result = await response.json();

        if (result.status === 'success') {
            onSuccess?.(result);
        } else {
            onError?.(result.message || 'Неизвестная ошибка');
        }
    } catch (err) {
        console.error('Ошибка при создании задачи:', err);
        onError?.('Сетевая ошибка');
    }
}

/**
 * Создание события
 * @param {Object} data - Данные события
 * @param {Function} onSuccess - Callback при успехе
 * @param {Function} onError - Callback при ошибке
 */
async function createEvent(data, onSuccess, onError) {
    try {
        // Экранируем данные
        const sanitizedData = {
            ...data,
            title: sanitizeHTML(data.title),
            description: sanitizeHTML(data.description),
            event_type: sanitizeHTML(data.event_type)
        };
        
        const response = await fetch('/todo/api/event/create/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCSRFToken()
            },
            body: JSON.stringify(sanitizedData)
        });

        const result = await response.json();

        if (result.status === 'ok') {
            onSuccess?.(result);
        } else {
            onError?.(result.message || 'Неизвестная ошибка');
        }
    } catch (err) {
        console.error('Ошибка при создании события:', err);
        onError?.('Сетевая ошибка');
    }
}


/**
 * Универсальная функция автопродления для текстовых полей
 * Поддерживает: ввод, фокус, стрелки, Enter, клик, debounce, позиционирование
 *
 * @param {string} inputID - ID текстового поля ввода
 * @param {string|null} hiddenId - ID скрытого поля (если нужно сохранить ID)
 * @param {string} url - URL для автопродления (например: /todo/autocomplete/category/)
 */

function initAutocomplete(inputID, hiddenId, url) {
    const input = document.getElementById(inputID)
    let debounceTimer;
    let suggestionsList = null;
    let selectedIndex = -1; // Для навигации стрелками

    if (!input) {
        console.warn(`Поле с ID "${inputID}" не найдено`);
        return;
    }

    // === Удаление подсказок при клике вне ===
    document.addEventListener('click', function (e) {
        if (suggestionsList && !input.contains(e.target) && !suggestionsList.contains(e.target)) {
            removeSuggestions();
        }
    });

    // === Ввод текста ===
    input.addEventListener('input', function () {
        clearTimeout(debounceTimer);
        const query = this.value.trim();
        if (query.length < 1) {
            removeSuggestions();
            return;
        }

        debounceTimer = setTimeout(() => {
            fetch(`${url}?q=${encodeURIComponent(query)}`)
                .then(response => {
                    if (!response.ok) throw new Error('Сеть: ошибка ответа');
                    return response.json();
                })
                .then(data => {
                    const results = Array.isArray(data.results) ? data.results : [];
                    showSuggestions(results);
                })
                .catch(err => {
                    console.error('Ошибка автодополнения:', err);
                    removeSuggestions();
                });
        }, 300);
    });

    // === Фокус (показать последние результаты) ===
    input.addEventListener('focus', function () {
        if (this.value.trim().length >= 1) {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                fetch(`${url}?q=${encodeURIComponent(this.value.trim())}`)
                    .then(response => response.json())
                    .then(data => {
                        const results = Array.isArray(data.results) ? data.results : [];
                        showSuggestions(results);
                    })
                    .catch(err => {
                        console.error('Ошибка при загрузке автодополнения:', err);
                    });
            }, 150);
        }
    });

    // === Потеря фокуса ===
    input.addEventListener('blur', () => {
        setTimeout(removeSuggestions, 200);
    });

    // === Навигация стрелками и Enter ===
    input.addEventListener('keydown', function (e) {
        if (!suggestionsList || !suggestionsList.children.length) return;
        const items = Array.from(suggestionsList.children);

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            selectedIndex = (selectedIndex + 1) % items.length;
            updateSelection(items);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            selectedIndex = selectedIndex <= 0 ? items.length - 1 : selectedIndex - 1;
            updateSelection(items);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (selectedIndex >= 0 && items[selectedIndex]) {
                const selected = items[selectedIndex];
                input.value = selected.textContent;
                if (hiddenId) {
                    const hiddenInput = document.getElementById(hiddenId);
                    if (hiddenInput) hiddenInput.value = selected.dataset.id;
                }
                removeSuggestions();
                input.focus();
            }
        }
    });

    function updateSelection(items) {
        items.forEach((item, index) => {
            item.classList.toggle('active', index === selectedIndex);
        });
    }

    function showSuggestions(results) {
        removeSuggestions();

        if (results.length === 0) return;

        suggestionsList = document.createElement('ul');
        suggestionsList.className = 'list-group shadow-sm';
        suggestionsList.style.position = 'absolute';
        suggestionsList.style.zIndex = '1060';
        suggestionsList.style.maxHeight = '200px';
        suggestionsList.style.overflowY = 'auto';
        suggestionsList.style.backgroundColor = 'white';
        suggestionsList.style.border = '1px solid #dee2e6';
        suggestionsList.style.borderRadius = '0.375rem';
        suggestionsList.style.listStyle = 'none';
        suggestionsList.style.padding = '0';
        suggestionsList.style.margin = '0';

        results.forEach(item => {
            const li = document.createElement('li');
            li.textContent = item.text;
            li.dataset.id = item.id;
            li.className = 'list-group-item list-group-item-action py-2 px-3';
            li.style.cursor = 'pointer';

            li.addEventListener('mouseenter', () => {
                selectedIndex = results.indexOf(item);
                updateSelection(Array.from(suggestionsList.children));
            });

            li.onclick = () => {
                input.value = item.text;
                if (hiddenId) {
                    const hiddenInput = document.getElementById(hiddenId);
                    if (hiddenInput) hiddenInput.value = item.id;
                }
                removeSuggestions();
                input.focus();
            };

            suggestionsList.appendChild(li);
        });

        document.body.appendChild(suggestionsList);

        const rect =input.getBoundingClientRect();
        suggestionsList.style.top = `${window.scrollY + rect.bottom}px`;
        suggestionsList.style.left = `${window.scrollX + rect.left}px`;
        suggestionsList.style.width = `${rect.width}px`;

        selectedIndex = -1;
    }

    function removeSuggestions() {
        if (suggestionsList && suggestionsList.parentNode) {
            suggestionsList.remove();
            suggestionsList = null;
        }
        selectedIndex = -1;
    }
}

// Экспорт (если используется в модулях)
// Функция для санитизации HTML
function sanitizeHTML(str) {
    if (typeof str !== 'string') return str;
    
    const temp = document.createElement('div');
    temp.textContent = str;
    return temp.innerHTML;
}

// Экспорт (если используется в модулях)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initAutocomplete, sanitizeHTML };
}
