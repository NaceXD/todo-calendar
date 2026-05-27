from django.test import TestCase, Client
from django.urls import reverse
from django.contrib.auth.models import User


class AccountsViewsTest(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            username='testuser',
            password='testpass',
            email='test@example.com'
        )

    def test_register_get(self):
        response = self.client.get(reverse('accounts:register'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Введите имя пользователя')

    def test_register_post_success(self):
        response = self.client.post(reverse('accounts:register'), {
            'username': 'newuser',
            'email': 'new@example.com',
            'password1': 'complex_password123',
            'password2': 'complex_password123'
        })
        self.assertEqual(response.status_code, 302)
        self.assertTrue(User.objects.filter(username='newuser').exists())

    def test_register_post_email_exists(self):
        response = self.client.post(reverse('accounts:register'), {
            'username': 'newuser',
            'email': 'test@example.com',  # уже существует
            'password1': 'complex_password123',
            'password2': 'complex_password123'
        })
        self.assertEqual(response.status_code, 200)
        self.assertFormError(response, 'form', 'email', 'Пользователь с таким email уже существует.')

    def test_password_reset_start_get(self):
        response = self.client.get(reverse('accounts:password_reset_start'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Введите имя пользователя')

    def test_password_reset_start_post_success(self):
        response = self.client.post(reverse('accounts:password_reset_start'), {
            'username': 'testuser'
        })
        self.assertEqual(response.status_code, 302)
        self.assertIn('reset_user_id', self.client.session)

    def test_password_reset_start_post_user_not_found(self):
        response = self.client.post(reverse('accounts:password_reset_start'), {
            'username': 'unknown'
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Пользователь с таким именем не найден.')

    def test_password_reset_verify_get(self):
        session = self.client.session
        session['reset_user_id'] = self.user.id
        session.save()
        response = self.client.get(reverse('accounts:password_reset_verify'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, '@')

    def test_password_reset_verify_post_success(self):
        # Подготовка сессии
        session = self.client.session
        session['reset_user_id'] = self.user.id
        session['reset_positions'] = [0, 1, 2]
        session.save()

        # Получаем email и ожидаемые символы
        email = self.user.email
        local_part = email.split('@')[0]
        expected_chars = ''.join(local_part[i] for i in [0, 1, 2])

        response = self.client.post(reverse('accounts:password_reset_verify'), {
            'chars': expected_chars
        })
        self.assertEqual(response.status_code, 302)
        self.assertIn('password_reset_user_id', self.client.session)

    def test_password_reset_verify_post_wrong_chars(self):
        session = self.client.session
        session['reset_user_id'] = self.user.id
        session['reset_positions'] = [0, 1, 2]
        session.save()

        response = self.client.post(reverse('accounts:password_reset_verify'), {
            'chars': 'xxx'
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Неверно. Осталось попыток: 2')

    def test_password_reset_confirm_get(self):
        session = self.client.session
        session['password_reset_user_id'] = self.user.id
        session.save()
        response = self.client.get(reverse('accounts:password_reset_confirm'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Введите пароль')

    def test_password_reset_confirm_post_success(self):
        session = self.client.session
        session['password_reset_user_id'] = self.user.id
        session.save()

        response = self.client.post(reverse('accounts:password_reset_confirm'), {
            'password1': 'new_complex_password123',
            'password2': 'new_complex_password123'
        })
        self.assertEqual(response.status_code, 302)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('new_complex_password123'))

    def test_password_reset_confirm_post_password_mismatch(self):
        session = self.client.session
        session['password_reset_user_id'] = self.user.id
        session.save()

        response = self.client.post(reverse('accounts:password_reset_confirm'), {
            'password1': 'newpass',
            'password2': 'mismatch'
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Пароли не совпадают.')

    def test_password_reset_confirm_post_short_password(self):
        session = self.client.session
        session['password_reset_user_id'] = self.user.id
        session.save()

        response = self.client.post(reverse('accounts:password_reset_confirm'), {
            'password1': 'short',
            'password2': 'short'
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Пароль должен быть не менее 8 символов.')