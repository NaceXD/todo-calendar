import random
from django.shortcuts import render, redirect
from django.contrib.auth import login, logout
from django.contrib.auth.models import User
from django.contrib import messages
from .forms import RegisterForm
from django_ratelimit.decorators import ratelimit


def register(request):
    if request.method == 'POST':
        form = RegisterForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user)
            messages.success(request, f'Добро пожаловать, {user.username}! Ваш аккаунт успешно создан.')
            return redirect('todo:dashboard')
        else:
            for field, errors in form.errors.items():
                for error in errors:
                    messages.error(request, f"{form.fields[field].label}: {error}")
    else:
        form = RegisterForm()
    return render(request, 'accounts/register.html', {'form': form})



def password_reset_start(request):
    if request.method == 'POST':
        username = request.POST.get('username')
        try:
            user = User.objects.get(username=username)
            request.session['reset_user_id'] = user.id
            return redirect('accounts:password_reset_verify')
        except User.DoesNotExist:
            messages.info(request, 'Если аккаунт существует, вы получите инструкции на email.')
    return render(request, 'accounts/password_reset_start.html')



@ratelimit(key='session', rate='3/h', method='POST')
def password_reset_verify(request):
    user_id = request.session.get('reset_user_id')
    if not user_id:
        return redirect('accounts:password_reset_start')

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        messages.error(request, 'Пользователь не найден.')
        return redirect('accounts:password_reset_start')

    email = user.email
    local_part = email.split('@')[0]
    domain = email.split('@')[1]

    if len(local_part) < 3:
        messages.error(request, 'Email слишком короткий для проверки.')
        return redirect('accounts:password_reset_start')

    if 'reset_positions' not in request.session:
        positions = sorted(random.sample(range(len(local_part)), 3))
        request.session['reset_positions'] = positions
    else:
        positions = request.session['reset_positions']

    # Создаём маску
    masked_local = list(local_part)
    for i in positions:
        masked_local[i] = '*'
    masked_email = ''.join(masked_local) + '@' + domain

    request.session.setdefault('attempts', 0)
    max_attempts = 3

    if request.method == 'POST':
        request.session['attempts'] += 1

        if request.session['attempts'] > max_attempts:
            messages.error(request, 'Превышено количество попыток. Попробуйте позже.')
            request.session.flush()
            return redirect('accounts:password_reset_start')

        entered_chars = request.POST.get('chars', '').strip()

        if len(entered_chars) != 3:
            messages.error(request, 'Введите ровно 3 символа.')
        else:
            expected_chars = ''.join(local_part[i] for i in positions)
            if entered_chars.lower() == expected_chars.lower():
                request.session['password_reset_user_id'] = user.id
                request.session['attempts'] = 0
                if 'reset_positions' in request.session:
                    del request.session['reset_positions']
                return redirect('accounts:password_reset_confirm')
            else:
                attempts_left = max_attempts - request.session['attempts']
                if attempts_left > 0:
                    messages.warning(request, f'Неверно. Осталось попыток: {attempts_left}')
                else:
                    messages.error(request, 'Превышено количество попыток. Попробуйте позже.')
                    request.session.flush()
                    return redirect('accounts:password_reset_start')

    attempts_left = max_attempts - request.session['attempts']

    return render(request, 'accounts/password_reset_verify.html', {
        'masked_email': masked_email,
        'attempts_left': attempts_left,
    })

def password_reset_confirm(request):
    user_id = request.session.get('password_reset_user_id')
    if not user_id:
        messages.error(request, 'Сессия истекла или проверка не пройдена.')
        return redirect('accounts:password_reset_start')

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        messages.error(request, 'Пользователь не найден.')
        return redirect('accounts:password_reset_start')

    if request.method == 'POST':
        password1 = request.POST.get('password1')
        password2 = request.POST.get('password2')

        if password1 != password2:
            messages.error(request, 'Пароли не совпадают.')
        else:
            try:
                from django.contrib.auth.password_validation import validate_password
                validate_password(password1, user)
                user.set_password(password1)
                user.save()
                logout(request)
                if 'password_reset_user_id' in request.session:
                    del request.session['password_reset_user_id']
                messages.success(request, 'Пароль успешно изменён. Войдите с новым паролем.')
                return redirect('accounts:login')
            except Exception as e:
                for error in e:
                    messages.error(request, error)

    return render(request, 'accounts/password_reset_confirm.html')