// === MÁQUINA DE ESTADOS (VSDM) ===
class StateMachine {
  constructor(initialState, states) {
    this.currentState = initialState;
    this.states = states;
    this.listeners = [];
  }

  transition(event, data = {}) {
    const currentStateConfig = this.states[this.currentState];
    if (currentStateConfig && currentStateConfig.on && currentStateConfig.on[event]) {
      const nextState = currentStateConfig.on[event];
      this.currentState = nextState;
      this.notify(event, data);

      // Ejecutar acciones del nuevo estado
      const nextStateConfig = this.states[nextState];
      if (nextStateConfig && nextStateConfig.entry) {
        nextStateConfig.entry(data);
      }
    }
  }

  addListener(callback) {
    this.listeners.push(callback);
  }

  notify(event, data) {
    this.listeners.forEach(callback => callback(this.currentState, event, data));
  }
}

// === CONFIGURACIÓN DE ESTADOS ===
const fieldStates = {
  idle: {
    on: {
      INPUT: 'validating',
      CLEAR: 'idle'
    }
  },
  validating: {
    on: {
      VALIDATION_SUCCESS: 'valid',
      VALIDATION_ERROR: 'invalid',
      INPUT: 'validating'
    },
    entry: (data) => {
      if (data.field) {
        showFieldStatus(data.field, 'validating');
      }
    }
  },
  valid: {
    on: {
      INPUT: 'validating',
      CLEAR: 'idle'
    },
    entry: (data) => {
      if (data.field) {
        showFieldStatus(data.field, 'success');
        showMessage(data.field, data.message || 'Campo válido', 'success');
      }
    }
  },
  invalid: {
    on: {
      INPUT: 'validating',
      CLEAR: 'idle'
    },
    entry: (data) => {
      if (data.field) {
        showFieldStatus(data.field, 'error');
        showMessage(data.field, data.message || 'Campo inválido', 'error');
      }
    }
  }
};

const appStates = {
  idle: {
    on: {
      LOGIN_START: 'login_loading',
      REGISTER_START: 'register_loading'
    }
  },
  login_loading: {
    on: {
      LOGIN_SUCCESS: 'authenticated',
      LOGIN_ERROR: 'idle'
    },
    entry: (data) => {
      showAppStatus('Iniciando sesión...', 'info');
    }
  },
  register_loading: {
    on: {
      REGISTER_SUCCESS: 'registered',
      REGISTER_ERROR: 'idle'
    },
    entry: (data) => {
      showAppStatus('Creando cuenta...', 'info');
    }
  },
  authenticated: {
    on: {
      LOGOUT: 'idle'
    },
    entry: (data) => {
      showAppStatus('¡Bienvenido! Sesión iniciada correctamente.', 'success');
    }
  },
  registered: {
    on: {
      LOGIN_START: 'login_loading'
    },
    entry: (data) => {
      showAppStatus('¡Cuenta creada exitosamente! Ahora puedes iniciar sesión.', 'success');
    }
  }
};

// === INSTANCIAS DE MÁQUINAS DE ESTADO ===
const fieldStateMachines = {};
const appStateMachine = new StateMachine('idle', appStates);

// === SIMULACIÓN DE BASE DE DATOS ===
const mockDatabase = {
  users: [
    { email: 'admin@test.com', username: 'admin', password: '123456' },
    { email: 'usuario@ejemplo.com', username: 'usuario123', password: 'password' }
  ]
};

// === UTILIDADES DE SIMULACIÓN ===
const simulateDelay = (min = 800, max = 2000) => {
  return new Promise(resolve => {
    setTimeout(resolve, Math.random() * (max - min) + min);
  });
};

// === FUNCIONES DE VALIDACIÓN ===
const validationRules = {
  email: {
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    message: 'Ingresa un email válido',
    async: async (email) => {
      await simulateDelay(1000, 1500);
      const exists = mockDatabase.users.some(user => user.email === email);
      return {
        isValid: true, // formato válido ya se controló con pattern
        exists: exists,
        message: exists ? 'Este email ya está registrado' : 'Email disponible'
      };
    }
  },

  username: {
    pattern: /^[a-zA-Z0-9_]{3,20}$/,
    message: 'Nombre de usuario: 3-20 caracteres, solo letras, números y _',
    async: async (username) => {
      await simulateDelay(800, 1200);
      const exists = mockDatabase.users.some(user => user.username === username);
      return {
        isValid: !exists,
        message: exists ? 'Nombre de usuario no disponible' : 'Nombre de usuario disponible'
      };
    }
  },

  // Unificamos mínimo 8 char (coherente con HTML minlength)
  password: {
    pattern: /.{8,}/,
    message: 'La contraseña debe tener al menos 8 caracteres',
    strength: (password) => {
      let score = 0;
      let feedback = [];

      if (password.length >= 8) score++; else feedback.push('mín. 8 caracteres');
      if (/[A-Z]/.test(password)) score++; else feedback.push('una mayúscula');
      if (/[0-9]/.test(password)) score++; else feedback.push('un número');
      if (/[^A-Za-z0-9]/.test(password)) score++; else feedback.push('un símbolo');

      return {
        score,
        level: score < 2 ? 'débil' : score < 3 ? 'media' : 'fuerte',
        feedback: feedback.join(', ')
      };
    }
  },

  name: {
    pattern: /^[a-zA-ZÀ-ÿ\s]{2,50}$/,
    message: 'Nombre: 2-50 caracteres, solo letras y espacios'
  },

  confirmPassword: (password, confirmPassword) => {
    return {
      isValid: password === confirmPassword,
      message: password === confirmPassword ? 'Las contraseñas coinciden' : 'Las contraseñas no coinciden'
    };
  }
};

// === FUNCIONES DE VALIDACIÓN ASÍNCRONA ===
async function validateField(fieldName, value, context = {}) {
  const rule = validationRules[fieldName];

  if (!rule) return { isValid: true, message: '' };

  // Validación básica por pattern
  if (rule.pattern && !rule.pattern.test(value)) {
    return { isValid: false, message: rule.message };
  }

  // Validaciones especiales
  if (fieldName === 'confirmPassword') {
    return validationRules.confirmPassword(context.password, value);
  }

  if (fieldName === 'password' && value.length >= 8) {
    const strength = rule.strength(value);
    return {
      isValid: true,
      message: `Contraseña ${strength.level}${strength.feedback ? ': falta ' + strength.feedback : ''}`,
      strength: strength.level
    };
  }

  // Validación asíncrona (con comportamiento distinto en login vs registro para email)
  if (rule.async) {
    // EMAIL: si estamos en login, no mostrar “disponible/ocupado”
    if (fieldName === 'email') {
      const form = document.querySelector('.form-section.active form');
      const isRegisterForm = form?.id === 'register-form';
      const result = await rule.async(value);

      if (isRegisterForm) {
        if (result.exists) {
          return { isValid: false, message: 'Este email ya está registrado' };
        }
        return { isValid: true, message: 'Email disponible' };
      }
      // En login solo devolvemos válido sin mensaje “disponible”
      return { isValid: true, message: '' };
    }

    // Para los demás campos async (p.ej. username)
    return await rule.async(value);
  }

  return { isValid: true, message: 'Campo válido' };
}

// === FUNCIONES DE UI ===
function showFieldStatus(fieldId, status) {
  const field = document.getElementById(fieldId);
  if (!field) return;
  const statusIcon = field.nextElementSibling;

  // Limpiar clases anteriores
  field.classList.remove('error', 'success', 'validating');

  if (!statusIcon) return;

  switch (status) {
    case 'validating':
      field.classList.add('validating');
      statusIcon.innerHTML = '<div class="loading" style="width:16px;height:16px;border-width:2px"></div>';
      statusIcon.style.color = '';
      break;
    case 'success':
      field.classList.add('success');
      statusIcon.textContent = '✓';
      statusIcon.style.color = '#22c55e';
      break;
    case 'error':
      field.classList.add('error');
      statusIcon.textContent = '✗';
      statusIcon.style.color = '#ef4444';
      break;
    default:
      statusIcon.innerHTML = '';
      statusIcon.style.color = '';
  }
}

function showMessage(fieldId, message, type) {
  const input = document.getElementById(fieldId);
  const errorMsg = document.getElementById(`${fieldId}-error`);
  const successMsg = document.getElementById(`${fieldId}-success`);

  // Limpiar mensajes anteriores
  errorMsg?.classList.remove('show');
  successMsg?.classList.remove('show');

  if (!input) return;

  if (type === 'error') {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', `${fieldId}-error`);
    if (errorMsg) {
      errorMsg.textContent = message;
      errorMsg.classList.add('show');
    }
  } else if (type === 'success' && message) {
    input.setAttribute('aria-invalid', 'false');
    input.setAttribute('aria-describedby', `${fieldId}-success`);
    if (successMsg) {
      successMsg.textContent = message;
      successMsg.classList.add('show');
    }
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}

function showAppStatus(message, type) {
  const statusElement = document.getElementById('status-message');
  if (!statusElement) return;
  statusElement.textContent = message;
  statusElement.className = `status-message ${type} show`;

  if (type === 'success' || type === 'error') {
    setTimeout(() => {
      statusElement.classList.remove('show');
    }, 5000);
  }
}

function setLoadingState(formId, isLoading) {
  const form = document.getElementById(formId);
  if (!form) return;
  const submitBtn = form.querySelector('.submit-btn');
  const btnText = submitBtn?.querySelector('.btn-text');
  const loadingSpinner = submitBtn?.querySelector('.loading');

  if (!submitBtn || !btnText || !loadingSpinner) return;

  if (isLoading) {
    form.classList.add('form-loading');
    submitBtn.disabled = true;
    btnText.style.display = 'none';
    loadingSpinner.style.display = 'inline-block';
  } else {
    form.classList.remove('form-loading');
    submitBtn.disabled = false;
    btnText.style.display = 'inline';
    loadingSpinner.style.display = 'none';
  }
}

// === MANEJO DE VALIDACIONES CONCURRENTES ===
// Mantengo validationPromises (compat), pero ahora usamos validationVersion (token race-safe)
const validationTimeouts = {};
const validationPromises = {};   // (legacy) mantenido para no romper compat
const validationVersion = {};    // token por campo

function debounceValidation(fieldId, value, context = {}) {
  // Cancelar timer previo
  if (validationTimeouts[fieldId]) {
    clearTimeout(validationTimeouts[fieldId]);
  }

  // Incrementar versión para invalidar respuestas previas
  validationVersion[fieldId] = (validationVersion[fieldId] || 0) + 1;
  const myVersion = validationVersion[fieldId];

  return new Promise((resolve) => {
    validationTimeouts[fieldId] = setTimeout(async () => {
      const fieldMachine = fieldStateMachines[fieldId];
      fieldMachine.transition('INPUT', { field: fieldId });

      try {
        const promise = validateField(fieldId.replace(/^(login|register)-/, ''), value, context);
        // Guardamos la promesa por compatibilidad (aunque ya no la marcamos con .cancelled)
        validationPromises[fieldId] = promise;

        const result = await promise;

        // Si hay una versión más nueva, descartar este resultado
        if (myVersion !== validationVersion[fieldId]) {
          return resolve(null);
        }

        if (result?.isValid) {
          fieldMachine.transition('VALIDATION_SUCCESS', {
            field: fieldId,
            message: result.message,
            strength: result.strength
          });
        } else {
          fieldMachine.transition('VALIDATION_ERROR', {
            field: fieldId,
            message: result?.message || 'Error de validación'
          });
        }

        resolve(result);
      } catch (error) {
        console.error('Error en validación:', error);
        if (myVersion !== validationVersion[fieldId]) {
          return resolve(null);
        }
        fieldMachine.transition('VALIDATION_ERROR', {
          field: fieldId,
          message: 'Error de validación'
        });
        resolve({ isValid: false, message: 'Error de validación' });
      }
    }, 500);
  });
}

// === SIMULACIÓN DE AUTENTICACIÓN ===
async function simulateLogin(email, password) {
  await simulateDelay(1500, 2500);

  const user = mockDatabase.users.find(u => u.email === email && u.password === password);

  if (!user) {
    // Claridad de testing: error determinista
    throw new Error('Credenciales incorrectas');
  }

  return { user: { email: user.email, username: user.username } };
}

async function simulateRegister(userData) {
  await simulateDelay(2000, 3000);

  // Verificar si el usuario ya existe
  const existingUser = mockDatabase.users.find(u =>
    u.email === userData.email || u.username === userData.username
  );

  if (existingUser) {
    if (existingUser.email === userData.email) {
      throw new Error('Este email ya está registrado');
    } else {
      throw new Error('Este nombre de usuario no está disponible');
    }
  }

  // Simular registro exitoso
  const newUser = {
    email: userData.email,
    username: userData.username,
    password: userData.password,
    name: userData.name
  };

  mockDatabase.users.push(newUser);
  return { user: { email: newUser.email, username: newUser.username, name: newUser.name } };
}

// === MANEJADORES DE EVENTOS ===
function handleFormToggle() {
  const toggleButtons = document.querySelectorAll('.toggle-btn');
  const loginSection = document.getElementById('login-section');
  const registerSection = document.getElementById('register-section');

  toggleButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetForm = btn.getAttribute('data-form');

      // Actualizar botones y aria-selected
      toggleButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      toggleButtons.forEach(b => b.setAttribute('aria-selected', String(b === btn)));

      // Mostrar formulario correspondiente + hidden accesible + foco inicial
      if (targetForm === 'login') {
        loginSection.classList.add('active');
        loginSection.removeAttribute('hidden');
        registerSection.classList.remove('active');
        registerSection.setAttribute('hidden', '');
        document.getElementById('login-email')?.focus();
      } else {
        registerSection.classList.add('active');
        registerSection.removeAttribute('hidden');
        loginSection.classList.remove('active');
        loginSection.setAttribute('hidden', '');
        document.getElementById('register-name')?.focus();
      }

      // Limpiar estados y mensajes
      clearAllValidations();
      document.getElementById('status-message')?.classList.remove('show');
    });
  });
}

function setupFieldValidation() {
  const fields = [
    'login-email', 'login-password',
    'register-name', 'register-email', 'register-username',
    'register-password', 'register-confirm-password'
  ];

  fields.forEach(fieldId => {
    // Crear máquina de estado para cada campo
    fieldStateMachines[fieldId] = new StateMachine('idle', fieldStates);

    const field = document.getElementById(fieldId);
    if (field) {
      field.addEventListener('input', async (e) => {
        const value = e.target.value.trim();

        if (value === '') {
          fieldStateMachines[fieldId].transition('CLEAR');
          showFieldStatus(fieldId, '');
          showMessage(fieldId, '', '');
          return;
        }

        // Contexto para validaciones que dependen de otros campos
        let context = {};
        if (fieldId === 'register-confirm-password') {
          context.password = document.getElementById('register-password').value;
        }

        await debounceValidation(fieldId, value, context);
      });

      // Validar confirmación de contraseña cuando cambie la contraseña
      if (fieldId === 'register-password') {
        field.addEventListener('input', async () => {
          const confirmField = document.getElementById('register-confirm-password');
          if (confirmField.value) {
            await debounceValidation('register-confirm-password', confirmField.value, {
              password: field.value
            });
          }
        });
      }
    }
  });
}

async function validateFormFields(fieldIds) {
  const results = await Promise.all(fieldIds.map(id => {
    const el = document.getElementById(id);
    if (!el || !el.value.trim()) return Promise.resolve({ isValid: false, message: 'Campo requerido' });
    const ctx = id === 'register-confirm-password'
      ? { password: document.getElementById('register-password').value }
      : {};
    return validateField(id.replace(/^(login|register)-/, ''), el.value.trim(), ctx);
  }));

  // Marcar visualmente si hay fallos
  results.forEach((r, i) => {
    const id = fieldIds[i];
    if (!r?.isValid) {
      fieldStateMachines[id].transition('VALIDATION_ERROR', { field: id, message: r?.message || 'Campo inválido' });
    }
  });

  return results.every(r => r?.isValid);
}

function setupFormSubmission() {
  // Login Form
  const loginForm = document.getElementById('login-form');
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    if (!email || !password) {
      showAppStatus('Por favor completa todos los campos', 'error');
      return;
    }

    appStateMachine.transition('LOGIN_START');
    setLoadingState('login-form', true);

    try {
      // Revalidación rápida antes de enviar
      const ok = await validateFormFields(['login-email', 'login-password']);
      if (!ok) {
        showAppStatus('Revisá los campos marcados', 'error');
        setLoadingState('login-form', false);
        return;
      }

      const result = await simulateLogin(email, password);
      appStateMachine.transition('LOGIN_SUCCESS', result);

      // Simular redirección o acción post-login
      setTimeout(() => {
        showAppStatus('Redirigiendo al dashboard...', 'info');
      }, 2000);

    } catch (error) {
      appStateMachine.transition('LOGIN_ERROR');
      showAppStatus(error.message, 'error');
    } finally {
      setLoadingState('login-form', false);
    }
  });

  // Register Form
  const registerForm = document.getElementById('register-form');
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = {
      name: document.getElementById('register-name').value,
      email: document.getElementById('register-email').value,
      username: document.getElementById('register-username').value,
      password: document.getElementById('register-password').value,
      confirmPassword: document.getElementById('register-confirm-password').value
  };

    // Validar campos completos
    if (!formData.name || !formData.email || !formData.username ||
        !formData.password || !formData.confirmPassword) {
      showAppStatus('Por favor completa todos los campos', 'error');
      return;
    }

    // Validar que las contraseñas coincidan
    if (formData.password !== formData.confirmPassword) {
      showAppStatus('Las contraseñas no coinciden', 'error');
      return;
    }

    appStateMachine.transition('REGISTER_START');
    setLoadingState('register-form', true);

    try {
      // Revalidación rápida antes de enviar
      const ok = await validateFormFields([
        'register-name', 'register-email', 'register-username', 'register-password', 'register-confirm-password'
      ]);
      if (!ok) {
        showAppStatus('Revisá los campos marcados', 'error');
        setLoadingState('register-form', false);
        return;
      }

      const result = await simulateRegister(formData);
      appStateMachine.transition('REGISTER_SUCCESS', result);

      // Cambiar al formulario de login después del registro exitoso
      setTimeout(() => {
        document.querySelector('[data-form="login"]')?.click();
      }, 3000);

    } catch (error) {
      appStateMachine.transition('REGISTER_ERROR');
      showAppStatus(error.message, 'error');
    } finally {
      setLoadingState('register-form', false);
    }
  }
)}

function clearAllValidations() {
  Object.keys(fieldStateMachines).forEach(fieldId => {
    fieldStateMachines[fieldId].transition('CLEAR');
    showFieldStatus(fieldId, '');
    showMessage(fieldId, '', '');
  });
}

// === FUNCIONES DE UTILIDAD PARA DEMO ===
function addDemoData() {
  // Agregar algunos usuarios de ejemplo para testing
  const demoUsers = [
    { email: 'demo@test.com', username: 'demo', password: 'demo123', name: 'Usuario Demo' },
    { email: 'test@example.com', username: 'test', password: 'test123', name: 'Usuario Test' }
  ];

  demoUsers.forEach(user => {
    const exists = mockDatabase.users.some(u => u.email === user.email);
    if (!exists) {
      mockDatabase.users.push(user);
    }
  });
}

function addKeyboardNavigation() {
  // Navegación con Enter entre campos
  const fields = document.querySelectorAll('input');
  fields.forEach((field, index) => {
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.type !== 'submit') {
        e.preventDefault();
        const nextField = fields[index + 1];
        if (nextField) {
          nextField.focus();
        } else {
          // Si es el último campo, enviar el formulario
          const form = field.closest('form');
          if (form) {
            const submitBtn = form.querySelector('.submit-btn');
            if (submitBtn && !submitBtn.disabled) {
              submitBtn.click();
            }
          }
        }
      }
    });
  });
}

// === INICIALIZACIÓN ===
document.addEventListener('DOMContentLoaded', function () {
  console.log('🚀 Sistema de autenticación inicializado');

  // Configurar funcionalidades
  handleFormToggle();
  setupFieldValidation();
  setupFormSubmission();
  addDemoData();
  addKeyboardNavigation();

  // Listener global para máquina de estados de la aplicación
  appStateMachine.addListener((state, event, data) => {
    console.log(`App State: ${state} | Event: ${event}`, data);
  });

  // Mostrar información de demo en consola
  console.log('📧 Cuentas de prueba disponibles:');
  console.log('Email: admin@test.com | Password: 123456');
  console.log('Email: demo@test.com | Password: demo123');
  console.log('Email: test@example.com | Password: test123');

  // Importante: ya TENÉS @keyframes spin en CSS.
  // Eliminamos la inyección dinámica para no duplicar definiciones.
  // (mantengo este bloque comentado para no “sacar pares”)
  /*
  const style = document.createElement('style');
  style.textContent = `
    @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
  `;
  document.head.appendChild(style);
  */
});

// === FUNCIONES AUXILIARES PARA DEBUGGING ===
window.authDebug = {
  getState: () => appStateMachine.currentState,
  getFieldStates: () => Object.keys(fieldStateMachines).reduce((acc, key) => {
    acc[key] = fieldStateMachines[key].currentState;
    return acc;
  }, {}),
  simulateError: (type) => {
    if (type === 'network') {
      showAppStatus('Error de conexión. Intenta nuevamente.', 'error');
    } else if (type === 'validation') {
      showAppStatus('Error en la validación de datos.', 'error');
    }
  },
  clearStates: () => {
    clearAllValidations();
    document.getElementById('status-message')?.classList.remove('show');
  },
  addUser: (user) => {
    mockDatabase.users.push(user);
    console.log('Usuario agregado:', user);
  },
  listUsers: () => {
    console.table(mockDatabase.users);
  }
};

// Exportar funciones para testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    StateMachine,
    validateField,
    simulateLogin,
    simulateRegister,
    fieldStates,
    appStates
  };
}
