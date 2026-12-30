/**
 * Andreani Admin JavaScript
 */
(function($) {
  'use strict';

  const ORIGEN_VISIBLES = 5;

  /* --- Shared utility --- */
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function escapeAttr(str) {
    return escapeHtml(String(str == null ? '' : str)).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ========================================
   * RESULTADO DE COTIZACIÓN (AndreaniQuote)
   * ======================================== */
  const AndreaniQuote = {
    config() {
      return window.andreani_admin || {};
    },

    t(key) {
      return (this.config().i18n || {})[key] || '';
    },

    kind(rate) {
      const key = (String(rate.label || '') + ' ' + String(rate.id || ''))
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[-_]+/g, ' ');

      if (key.indexOf('sucursal') !== -1) return { icon: 'en-sucursal', title: 'rate_branch' };
      if (/llega hoy|same ?day/.test(key)) return { icon: 'llega-hoy', title: 'rate_today' };
      if (key.indexOf('bigger') !== -1) return { icon: 'estandar', title: 'rate_home', chip: 'rate_bigger' };
      return { icon: 'estandar', title: 'rate_home' };
    },

    price(cost) {
      const parts = (parseFloat(cost) || 0).toFixed(2).split('.');
      return '<span class="andr-rate__amount">$ ' + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '</span>'
        + '<span class="andr-rate__cents">' + parts[1] + '</span>';
    },

    card(rate, cheapest) {
      const base = this.config().services_icons_url || '';
      const kind = this.kind(rate);
      const icons = (this.config().box_preview || {}).service_icons || {};
      const chip = (tone, key, icon) => ' <span class="andr-badge andr-badge--' + tone + ' andr-badge--sm">'
        + (icon && icons[icon] ? '<img class="andr-service-icon" src="' + escapeAttr(icons[icon]) + '" alt="" aria-hidden="true">' : '')
        + escapeHtml(this.t(key)) + '</span>';

      return '<div class="andr-rate">'
        + '<span class="andr-rate__icon">'
        + '<img class="andr-rate__img" src="' + escapeAttr(base + kind.icon + '.svg') + '" alt="">'
        + '<img class="andr-rate__img andr-rate__img--hover" src="' + escapeAttr(base + kind.icon + '-rojo.svg') + '" alt="">'
        + '</span>'
        + '<span class="andr-rate__text">'
        + '<span class="andr-rate__title">' + escapeHtml(this.t(kind.title)) + (kind.chip ? chip('info', kind.chip, 'bigger') : '') + (cheapest ? chip('success', 'rate_cheapest') : '') + '</span>'
        + '<span class="andr-rate__sub">' + escapeHtml(String(rate.label || '')) + '</span>'
        + '</span>'
        + '<span class="andr-rate__price">' + this.price(rate.cost) + '</span>'
        + '</div>';
    },

    rates($box, rates, skipped) {
      const cheapest = rates.length > 1 ? Math.min.apply(null, rates.map((r) => parseFloat(r.cost) || 0)) : null;
      let marked = false;

      const note = skipped && skipped.length
        ? '<div class="andr-dispatch__warnbox">' + escapeHtml(this.t('sim_skipped') + ' ' + skipped.join(', ')) + '</div>'
        : '';

      $box.removeAttr('aria-busy').removeClass('andr-stale').html(rates.map((r) => {
        const isCheapest = !marked && cheapest !== null && (parseFloat(r.cost) || 0) === cheapest;
        marked = marked || isCheapest;
        return this.card(r, isCheapest);
      }).join('') + note).prop('hidden', false);
    },

    error($box, message) {
      $box.removeAttr('aria-busy').removeClass('andr-stale').html('<div class="andr-dispatch__warnbox">' + escapeHtml(message) + '</div>').prop('hidden', false);
    },

    show($box, res, xhr) {
      const i18n = this.config().i18n || {};

      if (xhr) {
        const data = (xhr.responseJSON && xhr.responseJSON.data) || {};
        this.error($box, data.message || i18n.quote_error || 'Error de red.');
      } else if (res.success && res.data.rates && res.data.rates.length) {
        this.rates($box, res.data.rates, res.data.skipped);
      } else {
        this.error($box, (res.data && res.data.message) || i18n.quote_error || 'Error al cotizar.');
      }
    }
  };

  /* ========================================
   * SETTINGS PAGE (AndreaniAdmin)
   * ======================================== */
  const AndreaniAdmin = {
    originalCredential: '',

    config: window.andreani_admin || {},

    init() {
      this.bindFormEvents();
      this.initProductsWarning();
      this.initCredentialField();
      this.initCpOrigenValidation();
      this.initRefreshContratos();
      this.initConfigPorModo();
      this.initToggles();
      this.initTraerDireccion();
      this.initOrigen();
      // Diferido: AndreaniTabs.init() corre despues y restaura la solapa guardada,
      // que pisaria el foco si lo pusieramos ahora.
      setTimeout(() => this.focusCredentialWhenEmpty(), 0);
    },

    /* --- Event Bindings --- */
    bindFormEvents() {
      $(document).on('submit', 'form', (e) => this.validateForm(e));
      $(document).on('click', '.andreani-cancel-edit', (e) => {
        e.preventDefault();
        this.cancelCredentialEdit();
      });
    },

    /* --- Products Warning (collapsible) --- */
    initProductsWarning() {
      $('.andreani-products-warning').on('click', '.andreani-products-warning__header', (e) => {
        const $warning = $(e.currentTarget).closest('.andreani-products-warning');
        $warning.toggleClass('andreani-products-warning--collapsed andreani-products-warning--expanded');
      });
    },

    /* --- Credential Field --- */
    initCredentialField() {
      const $field = $('input[id*="hash_andreani"]');
      if (!$field.length) return;

      this.originalCredential = $field.val();

      // Bloquear autofill agresivo del browser (Chrome ignora autocomplete=off
      // en password fields). Combo: new-password + readonly hasta primer focus.
      $field.attr({
        autocomplete: 'new-password',
        autocorrect: 'off',
        autocapitalize: 'off',
        spellcheck: 'false',
      });
      if (!this.originalCredential) {
        $field.attr('readonly', 'readonly');
        $field.one('focus mousedown', function() {
          $(this).removeAttr('readonly');
        });
      }

      $field.wrap('<div class="andreani-credential-wrapper"></div>');

      const $toggle = $('<span class="andreani-credential-toggle dashicons dashicons-visibility" title="Mostrar/ocultar credencial"></span>');
      $field.after($toggle);
      $toggle.on('click', function() {
        const isPassword = $field.attr('type') === 'password';
        $field.attr('type', isPassword ? 'text' : 'password');
        $toggle.toggleClass('dashicons-visibility dashicons-hidden');
      });

      const $cancel = $('<button type="button" class="andreani-cancel-edit">Cancelar</button>').hide();
      $field.closest('.andreani-credential-wrapper').after($cancel);

      $field.on('input', () => {
        const hasChanged = $field.val() !== this.originalCredential;
        $('.andreani-cancel-edit').toggle(hasChanged);
        $('.andreani-cliente-info').toggleClass('andreani-cliente-info--hidden', hasChanged);
        $('.andreani-cliente-summary').toggleClass('andreani-cliente-summary--hidden', hasChanged);
        $('.andreani-modos-panel--contratos').toggleClass('andreani-modos-panel--hidden', hasChanged);
      });
    },

    cancelCredentialEdit() {
      const $field = $('input[id*="hash_andreani"]');
      $field.val(this.originalCredential).trigger('blur');
      $('.andreani-cancel-edit').hide();
      $('.andreani-cliente-info').removeClass('andreani-cliente-info--hidden');
      $('.andreani-cliente-summary').removeClass('andreani-cliente-summary--hidden');
      $('.andreani-modos-panel--contratos').removeClass('andreani-modos-panel--hidden');
    },

    focusCredentialField() {
      const $field = $('input[id*="hash_andreani"]');
      if (!$field.length) return;
      // El campo arranca readonly como anti-autofill: sin quitarlo, el foco
      // programatico deja el input enfocado pero no editable.
      $field.removeAttr('readonly').trigger('focus');
    },

    focusCredentialWhenEmpty() {
      const $field = $('input[id*="hash_andreani"]');
      if (!$field.length || String($field.val() || '').trim()) return;

      const $tab = $('.andr-tabs__item[data-tab="cuenta"]');
      if ($tab.length && !$tab.hasClass('andr-tabs__item--active')) {
        $tab.trigger('click');
      }

      this.focusCredentialField();
    },

    /* --- CP Origen Status --- */
    initCpOrigenValidation() {
      const $cp = $('input[id*="cp_origen"]');
      if (!$cp.length) return;

      const $status = $('<div class="andreani-cp-status" role="alert"></div>');
      const $campo = $cp.closest('.andreani-origen-campo');
      ($campo.length ? $campo : $cp.closest('td, fieldset')).append($status);

      // Si el back marcó el CP como inválido, mostrar warning al cargar (solo si hay un CP guardado)
      if (this.config.cp_origen_saved && this.config.cp_origen_valid === 'no') {
        $status.text('No se encontró ninguna sucursal de Andreani que atienda este código postal.')
          .addClass('andreani-cp-status--error').show();
        $cp.addClass('andreani-field-error');
      }

      // Limpiar estado al editar
      $cp.on('input', () => {
        $status.removeClass('andreani-cp-status--success andreani-cp-status--error').text('').hide();
        $cp.removeClass('andreani-field-error andreani-field-success');
      });
    },

    /* --- Traer la dirección de la tienda --- */
    initTraerDireccion() {
      $(document).on('click', '.andreani-origen-traer', (e) => {
        const datos = $(e.currentTarget).data('andreani-origen-tienda');
        if (!datos || typeof datos !== 'object') return;

        Object.keys(datos).forEach((campo) => {
          if (campo === 'cp_tienda') return;
          const $input = $('#andreani_origen_' + campo);
          if ($input.length) $input.val(datos[campo]).trigger('change');
        });

        const $cp = $('input[id*="cp_origen"]');
        const cpTienda = this.normalizarCp(datos.cp_tienda);
        const cpCambio = Boolean(cpTienda && $cp.length && this.normalizarCp($cp.val()) !== cpTienda);
        if (cpCambio) {
          $cp.val(cpTienda).trigger('input').trigger('blur');
        }

        $('[data-andreani-origen-desde-tienda]').val('1');
        const $boton = $(e.currentTarget);
        $boton.siblings('.andreani-origen-traer__aviso').prop('hidden', false);
        $boton.siblings('[data-andreani-origen-aviso-cp]')
          .text(this.i18n('origen_cp_traido', 'También actualizamos tu código postal de origen con el de la tienda (%s). Si despachás desde otro lugar, corregilo antes de guardar.').replace('%s', cpTienda))
          .prop('hidden', !cpCambio);
      });

      // Si despues de traerla la retoca a mano, la direccion vuelve a ser suya.
      $(document).on('input', '.andreani-origen-grid input[type="text"]', () => {
        $('[data-andreani-origen-desde-tienda]').val('');
      });
    },

    /* --- Sucursal de origen --- */
    origenRequests: {},
    origenTimer: null,
    origenPostcode: '',

    initOrigen() {
      const $despacho = $('[data-andreani-despacho]');
      const $cp = $('input[id*="cp_origen"]');
      if (!$despacho.length || !$cp.length) return;

      this.origenPostcode = String($cp.val() || '').trim();
      const listas = $despacho.find('[data-andreani-origen-lista]').toArray().map((el) => $(el));
      listas.forEach(($l) => this.initOrigenTarjeta($l));
      $despacho.addClass('andreani-despacho--js');

      const guardado = this.origenPostcode;
      const valido = (cp) => /^\d{4}$/.test(cp) || /^[A-Za-z]\d{4}[A-Za-z]{3}$/.test(cp);
      this.initOrigenDireccion($cp, valido);

      const refresh = () => {
        const postcode = String($cp.val() || '').trim();
        if (postcode === this.origenPostcode) return;
        this.origenPostcode = postcode;
        this.errorCpOrigen('');

        if (!guardado) {
          if (valido(postcode)) listas.forEach(($l) => this.loadOrigenSucursales($l, postcode));
          else if (postcode) this.errorCpOrigen(this.i18n('origen_cp_invalido', 'El código postal no tiene un formato válido (ej: 1425 o C1425ABC).'));
          return;
        }

        this.restaurarOrigen(listas);
        if (postcode === guardado) return;

        if (!valido(postcode)) {
          this.errorCpOrigen(this.i18n('origen_cp_invalido', 'El código postal no tiene un formato válido (ej: 1425 o C1425ABC).'));
          return;
        }
        this.preguntarOrigen(listas, postcode);
      };

      $('[data-andreani-cp-usar]').on('click', () => {
        $('[data-andreani-cp-respuesta]').val('usar');
        $('[data-andreani-cp-aviso]').prop('hidden', true);
        listas.forEach(($l) => {
          this.bloqueOrigen($l).data('origen-original', {
            html: $l.html(),
            valor: String($l.find('input[type="radio"]:checked').val() || '')
          });
          this.loadOrigenSucursales($l, this.origenPostcode);
        });
      });

      $('[data-andreani-cp-dejar]').on('click', () => {
        $('[data-andreani-cp-aviso]').prop('hidden', true);
        $despacho.find('[data-andreani-origen-badge]')
          .text(this.i18n('origen_elegida', 'Elegida por vos'))
          .removeClass('andr-badge--success')
          .addClass('andr-badge--info');
      });

      $cp.on('input change', () => {
        clearTimeout(this.origenTimer);
        this.origenTimer = setTimeout(refresh, 1000);
      });

      $cp.on('blur', () => {
        clearTimeout(this.origenTimer);
        refresh();
      });
    },

    errorCpOrigen(mensaje) {
      $('.andreani-cp-status')
        .removeClass('andreani-cp-status--success')
        .toggleClass('andreani-cp-status--error', Boolean(mensaje))
        .text(mensaje)
        .toggle(Boolean(mensaje));
    },

    restaurarOrigen(listas) {
      $('[data-andreani-cp-aviso]').prop('hidden', true);
      $('[data-andreani-cp-respuesta]').val('');

      listas.forEach(($lista) => {
        const $bloque = this.bloqueOrigen($lista);
        const original = $bloque.data('origen-original');
        if (original) {
          const clave = this.esOrigenBigger($lista) ? '1' : '0';
          if (this.origenRequests[clave]) this.origenRequests[clave].abort();
          $lista.html(original.html);
          $lista.find('input[type="radio"]').filter(function () { return $(this).val() === original.valor; }).prop('checked', true);
          $bloque.removeData('origen-original').removeClass('andreani-despacho__bloque--sin-lista');
          $bloque.find('[data-andreani-origen-estado]').empty().prop('hidden', true);
          $bloque.find('[data-andreani-origen-resumen]').prop('hidden', false);
          this.syncOrigenBuscador($lista);
        }
        this.actualizarResumenOrigen($lista);
      });
    },

    preguntarOrigen(listas, postcode) {
      const conLista = listas.filter(($l) => $l.find('input[type="radio"]').length);
      const pedidos = conLista.map(($lista) => $.post(ajaxurl, {
        action: 'andreani_origen_default',
        nonce: this.config.nonce_origen_default,
        postcode: postcode,
        bigger: this.esOrigenBigger($lista) ? '1' : '0'
      }));
      const fallo = () => this.errorCpOrigen(this.i18n('origen_error', 'No pudimos traer las sucursales. Probá de nuevo en unos minutos.'));

      $.when(...pedidos).then((...respuestas) => {
        if (this.origenPostcode !== postcode) return;

        const datos = (pedidos.length === 1 ? [respuestas[0]] : respuestas.map((r) => r[0]))
          .map((res) => (res && res.success && res.data) || {});
        if (!datos.length || datos.some((d) => !d.codigo)) {
          fallo();
          return;
        }

        const filas = [];
        conLista.forEach(($lista, i) => {
          const $elegida = $lista.find('input[type="radio"]:checked');
          const codigo = String($elegida.val() || $elegida.closest('.andreani-origen-opcion').attr('data-codigo') || '');
          if (codigo === String(datos[i].codigo)) return;

          const servicio = this.esOrigenBigger($lista)
            ? this.i18n('origen_para_bigger', 'Envíos grandes')
            : this.i18n('origen_para_paqueteria', 'Paquetería');
          const actual = this.bloqueOrigen($lista).find('[data-andreani-origen-nombre]').text();

          filas.push($('<li></li>').text(servicio + ': ' + actual + ' → ' + datos[i].nombre));
        });

        if (!filas.length) {
          if (conLista.length === listas.length) $('[data-andreani-cp-respuesta]').val('usar');
          return;
        }

        $('[data-andreani-cp-cambios]').empty().append(filas);
        $('[data-andreani-cp-aviso]').prop('hidden', false);
      }, fallo);
    },

    initOrigenDireccion($cp, valido) {
      const $dir = $('[data-andreani-origen-dir]');
      const $editar = $dir.find('[data-andreani-dir-editar]');
      const abrir = () => {
        $dir.addClass('andreani-origen-dir--abierta');
        $editar.attr('aria-expanded', 'true');
      };

      $dir.addClass('andreani-origen-dir--js');
      if ($dir.attr('data-error') === '1') {
        abrir();
        $cp.trigger('focus');
      }

      $editar.on('click', () => {
        abrir();
        $dir.find('input[type="text"]').first().trigger('focus');
      });

      $dir.find('[data-andreani-dir-listo]').on('click', () => {
        const campo = (nombre) => String($('#andreani_origen_' + nombre).val() || '').trim();
        const cp = String($cp.val() || '').trim();
        if (!campo('calle') || !campo('numero') || !campo('localidad') || !valido(cp)) return;

        $dir.find('[data-andreani-dir-linea]').text([campo('calle') + ' ' + campo('numero'), campo('localidad'), 'CP ' + cp].join(', '));
        $dir.addClass('andreani-origen-dir--completa').removeClass('andreani-origen-dir--abierta');
        $editar.attr('aria-expanded', 'false').trigger('focus');
      });
    },

    bloqueOrigen($lista) {
      return $lista.closest('[data-andreani-origen-bloque]');
    },

    esOrigenBigger($lista) {
      return String(this.bloqueOrigen($lista).attr('data-bigger')) === '1';
    },

    sufijoOrigen($lista) {
      return this.esOrigenBigger($lista) ? '_bigger' : '';
    },

    initOrigenTarjeta($lista) {
      const $bloque = this.bloqueOrigen($lista);
      const $input = $bloque.find('[data-andreani-origen-filtro]');

      $input.on('keydown', (e) => {
        if (e.key === 'Enter') e.preventDefault();
      });
      $input.on('input search', () => this.filtrarOrigenOpciones($lista));

      $bloque.on('click', '[data-andreani-origen-cambiar]', () => {
        if ($bloque.hasClass('andreani-despacho__bloque--abierto')) {
          this.cancelarOrigen($lista, true);
        } else {
          this.abrirOrigen($lista);
        }
      });
      $bloque.on('click', '[data-andreani-origen-cancelar]', () => this.cancelarOrigen($lista, true));

      $bloque.on('keydown', (e) => {
        if (e.key !== 'Escape' || !$bloque.hasClass('andreani-despacho__bloque--abierto')) return;
        e.preventDefault();
        e.stopPropagation();
        this.cancelarOrigen($lista, true);
      });

      // detail > 0 es un click real: las flechas del teclado tambien disparan click en el radio y cerrarian la tarjeta.
      $lista.on('click', '.andreani-origen-opcion', (e) => {
        if ($(e.target).closest('a').length || !e.originalEvent || e.originalEvent.detail === 0) return;
        setTimeout(() => this.confirmarOrigen($lista), 0);
      });
      $lista.on('keydown', 'input[type="radio"]', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        this.confirmarOrigen($lista);
      });
      $lista.on('keyup', 'input[type="radio"]', (e) => {
        if (e.key === ' ') this.confirmarOrigen($lista);
      });
      $lista.on('change', 'input[type="radio"]', () => this.actualizarResumenOrigen($lista));

      // El link vive dentro del <label>: sin esto, abrirlo tambien marca el radio.
      $lista.on('click', '.andreani-origen-opcion__mapa', (e) => e.stopPropagation());

      this.syncOrigenBuscador($lista);
    },

    abrirOrigen($lista) {
      const $bloque = this.bloqueOrigen($lista);
      $bloque.siblings('.andreani-despacho__bloque--abierto').each((i, el) => {
        this.cancelarOrigen($(el).find('[data-andreani-origen-lista]'), false);
      });

      $bloque.data('origen-previo', String($lista.find('input[type="radio"]:checked').val() || ''));
      $bloque.addClass('andreani-despacho__bloque--abierto');
      $bloque.find('[data-andreani-origen-cambiar]').attr('aria-expanded', 'true');
      this.syncOrigenBuscador($lista);
      $bloque.find('[data-andreani-origen-filtro]').trigger('focus');
    },

    cerrarOrigen($lista, devolverFoco) {
      const $bloque = this.bloqueOrigen($lista);
      if (!$bloque.hasClass('andreani-despacho__bloque--abierto')) return;

      $bloque.removeClass('andreani-despacho__bloque--abierto');
      const $boton = $bloque.find('[data-andreani-origen-cambiar]').attr('aria-expanded', 'false');
      if (devolverFoco) $boton.trigger('focus');
    },

    cancelarOrigen($lista, devolverFoco) {
      const previo = this.bloqueOrigen($lista).data('origen-previo');
      $lista.find('input[type="radio"]')
        .filter(function () { return $(this).val() === previo; })
        .prop('checked', true);
      this.actualizarResumenOrigen($lista);
      this.cerrarOrigen($lista, devolverFoco);
    },

    confirmarOrigen($lista) {
      this.actualizarResumenOrigen($lista);
      this.cerrarOrigen($lista, true);
    },

    actualizarResumenOrigen($lista) {
      const $elegida = $lista.find('input[type="radio"]:checked');
      if (!$elegida.length) return;

      const $bloque = this.bloqueOrigen($lista);
      const $opcion = $elegida.closest('.andreani-origen-opcion');
      const codigo = String($elegida.val() || '');
      const direccion = $opcion.find('.andreani-origen-opcion__direccion').text();

      $bloque.find('[data-andreani-origen-nombre]').text($opcion.find('.andreani-origen-opcion__nombre').text());
      $bloque.find('[data-andreani-origen-direccion]').text(direccion).attr('title', direccion);
      $bloque.find('[data-andreani-origen-badge]')
        .text(codigo === ''
          ? this.i18n('origen_recomendada_tag', 'Recomendada')
          : this.i18n('origen_elegida', 'Elegida por vos'))
        .toggleClass('andr-badge--success', codigo === '')
        .toggleClass('andr-badge--info', codigo !== '');
      $bloque.find('[data-andreani-origen-mapa]')
        .attr('href', direccion ? this.urlMapaOrigen(direccion) : '')
        .prop('hidden', !direccion);
      $bloque.find('[data-andreani-origen-pendiente]')
        .prop('hidden', codigo === String($bloque.attr('data-guardado') || ''));
    },

    loadOrigenSucursales($lista, postcode) {
      const bigger = this.esOrigenBigger($lista) ? '1' : '0';
      if (this.origenRequests[bigger]) {
        this.origenRequests[bigger].abort();
        delete this.origenRequests[bigger];
      }

      this.renderOrigenEstado($lista, 'cargando', this.i18n('origen_cargando', 'Buscando sucursales...'));

      const request = $.post(ajaxurl, {
        action: 'andreani_origen_sucursales',
        nonce: this.config.nonce_origen_sucursales,
        postcode: postcode,
        bigger: bigger
      })
        .done((res) => {
          const sucursales = (res && res.success && res.data && res.data.sucursales) || [];
          if (!sucursales.length) {
            this.renderOrigenEstado($lista, 'sin-resultados', bigger === '1'
              ? this.i18n('origen_sin_resultados_bigger', 'No encontramos sucursales que reciban envíos Bigger para ese código postal.')
              : this.i18n('origen_sin_resultados', 'No encontramos sucursales habilitadas como origen para ese código postal.'));
            return;
          }
          this.renderOrigenOpciones($lista, sucursales);
          this.loadOrigenDefault($lista, postcode);
        })
        .fail((jqXHR, textStatus) => {
          if (textStatus === 'abort') return;
          const message = (jqXHR.responseJSON && jqXHR.responseJSON.data && jqXHR.responseJSON.data.message)
            || this.i18n('origen_error', 'No pudimos traer las sucursales. Probá de nuevo en unos minutos.');
          this.renderOrigenEstado($lista, 'error', message);
        })
        .always(() => {
          if (this.origenRequests[bigger] === request) delete this.origenRequests[bigger];
        });
      this.origenRequests[bigger] = request;
    },

    loadOrigenDefault($lista, postcode) {
      $.post(ajaxurl, {
        action: 'andreani_origen_default',
        nonce: this.config.nonce_origen_default,
        postcode: postcode,
        bigger: this.esOrigenBigger($lista) ? '1' : '0'
      }).done((res) => {
        const data = (res && res.success && res.data) || {};
        if (!data.nombre) return;

        const $auto = $lista.find('.andreani-origen-opcion--auto');
        if (!$auto.length) return;

        $auto.find('.andreani-origen-opcion__nombre').text(data.nombre);
        $auto.find('.andreani-origen-opcion__direccion, .andreani-origen-opcion__mapa').remove();
        if (data.direccion) {
          $auto.find('.andreani-origen-opcion__cuerpo').append(
            '<span class="andreani-origen-opcion__detalle andreani-origen-opcion__direccion">' + escapeHtml(data.direccion) + '</span>'
          );
          $auto.append(this.linkMapaOrigen(data.direccion));
        }

        this.quitarOrigenDuplicada($lista, $auto, String(data.codigo || ''));
        this.actualizarResumenOrigen($lista);
      });
    },

    quitarOrigenDuplicada($lista, $auto, codigo) {
      if (!codigo) return;

      const $radio = $lista
        .find('.andreani-origen-opcion').not($auto)
        .find('input[type="radio"]')
        .filter(function () { return $(this).val() === codigo; });
      if (!$radio.length) return;

      if ($radio.is(':checked')) $auto.find('input[type="radio"]').prop('checked', true);

      const prefijo = 'andreani_origen[sucursales' + this.sufijoOrigen($lista) + '][' + codigo + ']';
      $lista.find('input[type="hidden"]')
        .filter(function () { return String(this.name || '').indexOf(prefijo) === 0; })
        .remove();
      $radio.closest('.andreani-origen-opcion').remove();
      this.syncOrigenBuscador($lista);
    },

    syncOrigenBuscador($lista) {
      this.bloqueOrigen($lista).find('[data-andreani-origen-filtro]').val('');
      this.filtrarOrigenOpciones($lista);
    },

    filtrarOrigenOpciones($lista) {
      const $bloque = this.bloqueOrigen($lista);
      const termino = String($bloque.find('[data-andreani-origen-filtro]').val() || '')
        .trim()
        .toLowerCase();

      const $opciones = $lista.find('.andreani-origen-opcion');
      let visibles = 0;
      let coincidencias = 0;

      $opciones.each(function (indice) {
        const $opcion = $(this);
        const texto = $opcion.find('.andreani-origen-opcion__nombre, .andreani-origen-opcion__direccion').text().toLowerCase();
        const coincide = termino ? texto.indexOf(termino) !== -1 : indice < ORIGEN_VISIBLES;
        const mostrar = coincide || $opcion.find('input[type="radio"]').is(':checked');
        $opcion.toggleClass('andreani-origen-opcion--oculta', !mostrar);
        if (coincide) coincidencias += 1;
        if (mostrar) visibles += 1;
      });

      $lista.find('.andreani-origen-estado--sin-coincidencias').remove();
      if (termino && coincidencias === 0) {
        $lista.append(
          '<p class="andreani-origen-estado andreani-origen-estado--sin-coincidencias">' +
            escapeHtml(this.i18n('origen_sin_coincidencias', 'Ninguna sucursal coincide con tu búsqueda.')) +
            '</p>'
        );
      }

      $bloque.find('[data-andreani-origen-mostrando]')
        .text(this.i18n('origen_mostrando', 'Mostrando %1$s de %2$s. Buscá para ver más.')
          .replace('%1$s', visibles)
          .replace('%2$s', $opciones.length))
        .prop('hidden', Boolean(termino) || visibles >= $opciones.length);
    },

    urlMapaOrigen(direccion) {
      return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(direccion + ', Argentina');
    },

    linkMapaOrigen(direccion) {
      return '<a class="andreani-origen-opcion__mapa" target="_blank" rel="noopener noreferrer" href="' + this.urlMapaOrigen(direccion) + '">' +
        escapeHtml(this.i18n('origen_ver_mapa', 'Ver en el mapa')) + '</a>';
    },

    renderOrigenEstado($lista, estado, mensaje) {
      const $bloque = this.bloqueOrigen($lista);
      this.cerrarOrigen($lista, false);
      $lista.empty();
      $bloque.addClass('andreani-despacho__bloque--sin-lista');
      $bloque.find('[data-andreani-origen-resumen]').prop('hidden', true);
      $bloque.find('[data-andreani-origen-estado]')
        .html(estado === 'cargando'
          ? AndreaniLoader.html({ size: 'sm', text: mensaje })
          : '<p class="andreani-origen-estado andreani-origen-estado--' + estado + '">' + escapeHtml(mensaje) + '</p>')
        .prop('hidden', false);
    },

    renderOrigenOpciones($lista, sucursales) {
      const sufijo = this.sufijoOrigen($lista);
      const radio = 'andreani_origen[sucursal' + sufijo + '_codigo]';
      const catalogo = 'andreani_origen[sucursales' + sufijo + '][';
      const parts = [
        '<input type="hidden" name="andreani_origen[sucursal' + sufijo + '_presente]" value="1" />',
        '<label class="andr-card andreani-origen-opcion andreani-origen-opcion--auto">' +
          '<input type="radio" name="' + radio + '" value="" checked />' +
          '<span class="andreani-origen-opcion__cuerpo">' +
            '<span class="andreani-origen-opcion__titulo">' +
              '<span class="andreani-origen-opcion__nombre">' +
                escapeHtml(this.i18n('origen_auto', 'La asigna Andreani por tu código postal')) +
              '</span>' +
              '<span class="andreani-origen-opcion__tag">' + escapeHtml(this.i18n('origen_recomendada_tag', 'Recomendada')) + '</span>' +
            '</span>' +
          '</span>' +
        '</label>'
      ];

      sucursales.forEach((sucursal) => {
        const codigo = escapeAttr(sucursal.codigo || '');
        if (!codigo) return;
        const nombre = escapeHtml(sucursal.nombre || sucursal.codigo || '');
        const direccion = sucursal.direccion
          ? '<span class="andreani-origen-opcion__detalle andreani-origen-opcion__direccion">' + escapeHtml(sucursal.direccion) + '</span>'
          : '';
        const mapa = sucursal.direccion ? this.linkMapaOrigen(sucursal.direccion) : '';

        parts.push(
          '<label class="andr-card andreani-origen-opcion">' +
            '<input type="radio" name="' + radio + '" value="' + codigo + '" />' +
            '<span class="andreani-origen-opcion__cuerpo">' +
              '<span class="andreani-origen-opcion__titulo"><span class="andreani-origen-opcion__nombre">' + nombre + '</span></span>' +
              direccion +
            '</span>' +
            mapa +
          '</label>' +
          '<input type="hidden" name="' + catalogo + codigo + '][nombre]" value="' + escapeAttr(sucursal.nombre || '') + '" />' +
          '<input type="hidden" name="' + catalogo + codigo + '][direccion]" value="' + escapeAttr(sucursal.direccion || '') + '" />'
        );
      });

      $lista.html(parts.join(''));

      const $bloque = this.bloqueOrigen($lista);
      $bloque.removeClass('andreani-despacho__bloque--sin-lista');
      $bloque.find('[data-andreani-origen-estado]').empty().prop('hidden', true);
      $bloque.find('[data-andreani-origen-resumen]').prop('hidden', false);
      this.actualizarResumenOrigen($lista);
      this.syncOrigenBuscador($lista);
    },

    i18n(key, fallback) {
      const strings = this.config.i18n || {};
      return strings[key] || fallback;
    },

    normalizarCp(cp) {
      const valor = String(cp == null ? '' : cp).trim();
      const cpa = valor.match(/^[A-Za-z](\d{4})[A-Za-z]{0,3}$/);
      return cpa ? cpa[1] : valor;
    },

    /* --- Refresh Contratos --- */
    initRefreshContratos() {
      $('.andreani-refresh-contratos').on('click', (e) => {
        e.preventDefault();
        const $btn = $(e.currentTarget);

        $btn.prop('disabled', true);
        const release = AndreaniLoader.busy(this.i18n('loader_contracts', 'Actualizando tus contratos…'));

        $.post(ajaxurl, { action: 'andreani_refresh_contratos', nonce: $btn.data('nonce') })
          .done((res) => {
            if (res.success) {
              this.showNotice(res.data.message, 'success');
              setTimeout(() => location.reload(), 1000);
            } else {
              this.showNotice(res.data?.message || 'Error al actualizar contratos.', 'error');
              $btn.prop('disabled', false);
            }
          })
          .fail(() => {
            this.showNotice('Error de conexión.', 'error');
            $btn.prop('disabled', false);
          })
          .always(release);
      });
    },

    /* --- Config por Modo --- */
    initConfigPorModo() {
      const $cards = $('.andreani-modo-card');
      const $hidden = $('input[id*="config_por_modo"]');
      if (!$cards.length || !$hidden.length) return;

      const syncConfig = () => {
        const config = {};
        $cards.each((_, el) => {
          const $card = $(el);
          const modo = $card.data('modo');
          config[modo] = {
            enabled: $card.find('.andreani-modo-enabled').is(':checked'),
            envio_gratis: $card.find('.andreani-modo-gratis').is(':checked'),
            envio_gratis_monto: parseFloat($card.find('.andreani-modo-monto').val()) || 0
          };
        });
        $hidden.val(JSON.stringify(config));
      };

      const updateStats = ($panel) => {
        const $modoCards = $panel.find('.andreani-modo-card');
        const total = $modoCards.length;
        const enabled = $modoCards.find('.andreani-modo-enabled:checked').length;
        const $stats = $panel.find('.andreani-contratos-stats');
        $stats.find('.andreani-contratos-stats__count').text(`${enabled}/${total}`);
        const state = enabled === total ? 'all' : (enabled > 0 ? 'partial' : 'none');
        $stats
          .removeClass('andreani-contratos-stats--all andreani-contratos-stats--partial andreani-contratos-stats--none')
          .addClass(`andreani-contratos-stats--${state}`);
      };

      $cards
        .on('click', '.andreani-modo-card__header', (e) => {
          if (!$(e.target).closest('.andreani-modo-card__toggle').length) {
            $(e.currentTarget).closest('.andreani-modo-card').toggleClass('andreani-modo-card--collapsed andreani-modo-card--expanded');
          }
        })
        .on('change', '.andreani-modo-enabled', (e) => {
          const $card = $(e.target).closest('.andreani-modo-card');
          $card.toggleClass('andreani-modo-card--disabled', !e.target.checked);
          updateStats($card.closest('.andreani-modos-panel'));
          syncConfig();
        })
        .on('change', '.andreani-modo-gratis', (e) => {
          $(e.target).closest('.andreani-modo-card').find('.andreani-modo-card__field--monto').toggleClass('andreani-hidden', !e.target.checked);
          syncConfig();
        })
        .on('input change', '.andreani-modo-monto', syncConfig);

      // Sync inicial: el hidden arranca con lo que PHP renderizó, pero forzamos una
      // pasada para garantizar que refleje el estado actual de las cards ante cualquier
      // desfasaje (ej. valor default vs card enabled por defecto).
      syncConfig();

      // Sync pre-submit: si algún change/input se perdió (race condition, evento
      // interceptado por otro listener), este último sync captura el estado final
      // antes de enviar el POST al server.
      $hidden.closest('form').on('submit', syncConfig);
    },

    /* --- Simple Toggles (Cotizador) --- */
    // El cotizador ahora usa un <select> binario (Desactivado/Activado).
    // La visibilidad del info box (que contiene los subfields) la maneja initConditionalVisibility
    // observando el valor del select cotizador_producto === "yes".
    // Acá solo queda el listener que muestra/oculta el field "Posición" según el modo.
    initToggles() {
      // Delegación en document — el info box puede estar oculto al inicio (data-hidden="true")
      // y los handlers directos en hidden elements no se disparan hasta que se muestran.
      $(document).on('change', '.andreani-cotizador-modo', function() {
        const isAuto = $(this).val() === 'auto';
        $('.andreani-cotizador-config__posicion').toggleClass('andreani-hidden', !isAuto);
      });

      $('.andr-tabs__panel .woocommerce-help-tip').css('margin-right', '12px');
    },

    /* --- Form Validation --- */
    validateForm(e) {
      const $cp = $('input[id*="cp_origen"]');
      if (!$cp.length) return true;

      const errors = [];
      const cpValue = $cp.val().trim();

      if (!cpValue) {
        errors.push('El campo "Código Postal Origen" es obligatorio.');
        this.highlightField($cp);
      } else if (!/^\d{4}$/.test(cpValue) && !/^[A-Za-z]\d{4}[A-Za-z]{3}$/.test(cpValue)) {
        errors.push('El "Código Postal Origen" no tiene un formato válido (ej: 1425 o C1425ABC).');
        this.highlightField($cp);
      }

      const $cred = $('input[id*="hash_andreani"]');
      if ($cred.length && !$cred.val().trim()) {
        errors.push('El campo "Credencial ID" es obligatorio.');
        this.highlightField($cred);
      }

      if (errors.length) {
        e.preventDefault();
        this.showNotice('Por favor revise los siguientes campos:<br>• ' + errors.join('<br>• '), 'error');
        const $first = $('.andreani-field-error').first();
        if ($first.length) {
          $('html, body').animate({ scrollTop: $first.offset().top - 100 }, 500);
        }
        return false;
      }

      $('.andreani-settings-wrapper').addClass('andreani-settings-wrapper--saving');
      return true;
    },

    highlightField($field) {
      $field.addClass('andreani-field-error');
      $field.one('focus', function() {
        $(this).removeClass('andreani-field-error');
      });
    },

    showNotice(message, type = 'info') {
      $('.andreani-admin-notice').remove();
      const $notice = $(`<div class="notice notice-${type} is-dismissible andreani-admin-notice"><p>${message}</p><button type="button" class="notice-dismiss"></button></div>`);
      let $target = $('.andr-tabs').first();
      if (!$target.length) {
        $target = $('table.form-table').filter((_, el) => !$(el).closest('.andreani-settings-hidden-fields').length).first();
      }
      ($target.length ? $target : $('form').first()).before($notice);
      $notice.find('.notice-dismiss').on('click', () => $notice.remove());
      if (type !== 'error') setTimeout(() => $notice.fadeOut(400, function() { $(this).remove(); }), 5000);
    }
  };

  /* ========================================
   * ASYNC TABLE LOADER (AndreaniTableLoader)
   * ======================================== */
  const AndreaniTableLoader = {
    loaded: false,
    config: window.andreani_admin || {},
    $container: null,
    $refreshBtn: null,
    isLoading: false,
    currentParams: {},

    /**
     * Se ejecuta después de cada render AJAX (los banners vienen en la misma
     * respuesta). Maneja AMBOS notices del header de la grilla con el mismo
     * patrón: auto-dismiss vía `data-auto-dismiss="<ms>"` + bind del ✕.
     */
    bindFallbackNotice() {
      const $notices = this.$container.find('.andreani-fallback-notice, .andreani-api-notice');
      if (!$notices.length) return;

      $notices.each(function() {
        const $notice = $(this);
        const dismiss = () => {
          $notice.addClass('is-dismissing');
          setTimeout(() => $notice.remove(), 320);
        };

        $notice.find('.andreani-fallback-notice__close, .andreani-api-notice__close').on('click', dismiss);

        const timeout = parseInt($notice.attr('data-auto-dismiss'), 10);
        if (timeout > 0) setTimeout(dismiss, timeout);
      });
    },

    init() {
      this.$container = $('#andreani-table-container');
      this.$refreshBtn = $('#andreani-refresh-table');

      if (!this.$container.length || !$('.andreani-shipments-wrap').data('async-load')) {
        return;
      }

      // Leer parámetros iniciales de la URL
      this.currentParams = this.getUrlParams();
      this.loadTable();
      this.bindEvents();
    },

    getUrlParams() {
      const params = new URLSearchParams(window.location.search);
      return {
        paged: params.get('paged') || 1,
        per_page: params.get('per_page') || '',
        orderby: params.get('orderby') || '',
        order: params.get('order') || '',
        andreani_status: params.get('andreani_status') || '',
        andreani_service: params.get('andreani_service') || '',
        s: params.get('s') || '',
        andreani_date_from: params.get('andreani_date_from') || '',
        andreani_date_to: params.get('andreani_date_to') || ''
      };
    },

    bindEvents() {
      const self = this;

      this.$refreshBtn.on('click', (e) => {
        e.preventDefault();
        if (!self.isLoading) {
          self.loadTable();
        }
      });

      // Intercept form submit for filters/search/pagination
      $(document).on('submit', '#andreani-shipments-form', (e) => {
        if (self.isLoading) {
          e.preventDefault();
          return;
        }

        e.preventDefault();
        self.loadTable();
      });

      // Pagination buttons (delegated para botones cargados dinámicamente)
      $(document).on('click', '#andreani-table-container .andreani-page-btn', (e) => {
        e.preventDefault();
        if (self.isLoading || $(e.currentTarget).attr('aria-disabled') === 'true') return;

        self.loadTable({ paged: $(e.currentTarget).attr('data-paged') || 1 });
      });

      $(document).on('click', '.andreani-per-page__btn', function(e) {
        e.preventDefault();
        if (self.isLoading) return;
        const $btn = $(this);
        const value = parseInt($btn.data('per-page'), 10);
        $('.andreani-per-page__btn').removeClass('is-active').attr('aria-pressed', 'false');
        $btn.addClass('is-active').attr('aria-pressed', 'true');
        self.currentParams.per_page = value;
        self.currentParams.paged = 1;
        self.loadTable();
      });

      // Sortable columns (delegated)
      $(document).on('click', '#andreani-table-container th.sortable a, #andreani-table-container th.sorted a', (e) => {
        e.preventDefault();
        if (self.isLoading) return;

        const href = $(e.currentTarget).attr('href');
        const params = new URLSearchParams(href.split('?')[1] || '');

        self.loadTable({
          orderby: params.get('orderby') || '',
          order: params.get('order') || ''
        });
      });

    },

    getFormParams() {
      const $form = $('#andreani-shipments-form');

      // Priorizar valores del form/container sobre los actuales
      const s = $form.find('input[name="s"]').val();

      const $activePerPage = $('.andreani-per-page__btn.is-active');
      const perPage = $activePerPage.length ? $activePerPage.data('per-page') : (this.currentParams.per_page || '');

      // Hidden inputs para los quick filter chips. Si el chip no fue activado,
      // mantenemos el valor actual de currentParams (que puede venir de URL).
      const dateFrom = $form.find('input[name="andreani_date_from"]').val();
      const dateTo = $form.find('input[name="andreani_date_to"]').val();

      return {
        s: s !== undefined ? s : this.currentParams.s,
        per_page: perPage,
        andreani_date_from: dateFrom !== undefined ? dateFrom : (this.currentParams.andreani_date_from || ''),
        andreani_date_to: dateTo !== undefined ? dateTo : (this.currentParams.andreani_date_to || '')
      };
    },

    loadTable(extraParams = {}) {
      const self = this;

      if (this.isLoading) {
        this.pendiente = $.extend(this.pendiente || {}, extraParams);
        return;
      }
      this.isLoading = true;

      // Obtener parámetros ANTES de mostrar el loader (que borra los selectores)
      const formParams = this.getFormParams();

      this.showLoader();

      // Merge order: currentParams ← formParams ← extraParams.
      // Si cambian filtros (o per_page), reseteamos paged a 1.
      const isFilterChange = extraParams.andreani_status !== undefined ||
                             extraParams.andreani_service !== undefined ||
                             extraParams.s !== undefined ||
                             extraParams.andreani_date_from !== undefined ||
                             extraParams.andreani_date_to !== undefined ||
                             extraParams.per_page !== undefined ||
                             (formParams.s !== this.currentParams.s) ||
                             (Boolean(this.currentParams.per_page) && String(formParams.per_page) !== String(this.currentParams.per_page)) ||
                             (formParams.andreani_date_from !== this.currentParams.andreani_date_from) ||
                             (formParams.andreani_date_to !== this.currentParams.andreani_date_to);

      let mergedParams = $.extend({}, this.currentParams, formParams, extraParams);

      if (isFilterChange && !extraParams.paged) {
        mergedParams.paged = 1;
      }

      this.currentParams = $.extend({}, mergedParams);

      const params = $.extend({}, mergedParams, {
        action: 'andreani_load_shipments_table',
        nonce: this.config.nonce_load_table
      });

      $.post(this.config.ajax_url || ajaxurl, params)
        .done((res) => AndreaniLoader.hide(self.$container, () => {
          if (res.success && res.data.html) {
            self.loaded = true;
            self.$container.html(res.data.html);
            AndreaniShipments.bindCopyEvents();
            self.bindFallbackNotice();
            self.updateUrl();
            // Al recargar la tabla los rows expandidos desaparecen del DOM (el HTML
            // nuevo trae todos los detail rows colapsados). Reseteamos el flag para
            // mantener la consistencia del estado.
            if (window.AndreaniRowExpander) {
              window.AndreaniRowExpander.currentExpandedId = null;
            }
            $(document).trigger('andreani:table-loaded');
          } else {
            self.showError(res.data?.message || self.t('table_error'));
          }
        }))
        .fail(() => AndreaniLoader.hide(self.$container, () => self.showError(self.t('table_error'))))
        .always(() => {
          self.isLoading = false;
          self.$refreshBtn.removeClass('andreani-refresh-btn--loading');
          const pendiente = self.pendiente;
          self.pendiente = null;
          if (pendiente) self.loadTable(pendiente);
        });
    },

    showLoader() {
      this.$refreshBtn.addClass('andreani-refresh-btn--loading');

      AndreaniLoader.show(this.$container, this.loaded
        ? { size: 'lg', text: this.t('loader_shipments_update') }
        : { size: 'lg', phrases: this.config.i18n.loader_shipments_phrases });
    },

    updateUrl() {
      const params = new URLSearchParams();
      params.set('page', new URLSearchParams(window.location.search).get('page') || 'andreani-shipping');

      const paged = parseInt(this.currentParams.paged, 10) || 1;
      if (paged > 1) params.set('paged', paged);
      if (this.currentParams.per_page) params.set('per_page', this.currentParams.per_page);
      if (this.currentParams.orderby) params.set('orderby', this.currentParams.orderby);
      if (this.currentParams.order) params.set('order', this.currentParams.order);
      if (this.currentParams.andreani_status) params.set('andreani_status', this.currentParams.andreani_status);
      if (this.currentParams.andreani_service) params.set('andreani_service', this.currentParams.andreani_service);
      if (this.currentParams.s) params.set('s', this.currentParams.s);
      if (this.currentParams.andreani_date_from) params.set('andreani_date_from', this.currentParams.andreani_date_from);
      if (this.currentParams.andreani_date_to) params.set('andreani_date_to', this.currentParams.andreani_date_to);

      const newUrl = window.location.pathname + '?' + params.toString();
      window.history.replaceState({}, '', newUrl);
    },

    showError(message) {
      const retryText = this.t('table_retry') !== 'table_retry' ? this.t('table_retry') : 'Reintentar';
      const errorHtml = `
        <div class="andreani-table-error">
          <svg class="andreani-table-error__icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          <p class="andreani-table-error__message">${escapeHtml(message)}</p>
          <button type="button" class="andreani-table-error__retry">${retryText}</button>
        </div>
      `;
      this.$container.html(errorHtml);

      this.$container.find('.andreani-table-error__retry').on('click', () => this.loadTable());
    },

    escapeHtml: escapeHtml,

    t(key) {
      return this.config.i18n?.[key] || key;
    }
  };

  /* ========================================
   * SHIPMENTS & ORDERS (AndreaniShipments)
   * ======================================== */
  const AndreaniShipments = {
    config: window.andreani_admin || {},

    init() {
      this.bindActionButtons();
      this.bindCopyEvents();
      this.bindModalEvents();
      this.bindExportButton();
      this.initCollapsibleNotices();
      this.bindErrorTooltips();
    },

    /* --- Collapsible Notices --- */
    initCollapsibleNotices() {
      const STORAGE_KEY = 'andreani_notice_expanded';

      const getExpandedState = () => {
        try {
          return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
        } catch { return {}; }
      };

      const saveExpandedState = (state) => {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {}
      };

      const expanded = getExpandedState();
      $('.andreani-notice--collapsible').each(function() {
        const key = $(this).data('collapse-key');
        if (key && expanded[key]) {
          $(this).removeClass('andreani-notice--collapsed');
        }
      });

      $(document).on('click', '.andreani-notice--collapsible .andreani-notice__header', function(e) {
        e.preventDefault();
        const $notice = $(this).closest('.andreani-notice');
        const key = $notice.data('collapse-key');
        const isExpanded = $notice.toggleClass('andreani-notice--collapsed').hasClass('andreani-notice--collapsed') === false;

        if (key) {
          const state = getExpandedState();
          state[key] = isExpanded;
          saveExpandedState(state);
        }
      });
    },

    /* --- Action Buttons (Retry, Download, Mark Shipped) --- */
    bindActionButtons() {
      const self = this;

      $(document).on('click', '.andreani-retry:not([disabled])', function(e) {
        e.preventDefault();
        const $btn = $(this);
        if ($btn.data('loading')) return;

        const orderId = $btn.data('order-id');
        const rollback = self.snapshotRow(orderId);
        self.applyOptimistic(orderId, {
          status: { class: 'pending', label: self.t('retry_loading') },
          hideActions: ['andreani-retry']
        });

        self.ajaxAction($btn, {
          action: $btn.data('action') || 'andreani_retry_order',
          nonce: $btn.data('nonce') || self.config.nonce_retry,
          loading: self.t('retry_loading'),
          success: self.t('retry_success'),
          error: self.t('retry_error'),
          onSuccess: (res) => self.reloadAfterSuccess($btn, res.data?.row_html),
          onFail: () => { if (rollback) rollback(); }
        });
      });

      $(document).on('click', '.andreani-recipient-form__submit', function(e) {
        e.preventDefault();
        e.stopPropagation();
        const $form = $(this).closest('.andreani-recipient-form');
        if (!$form.length) return;
        self.handleRecipientFormSubmit($form);
      });

      $(document).on('click', '.andreani-recipient-form__edit-toggle', function(e) {
        e.preventDefault();
        e.stopPropagation();
        const $btn = $(this);
        const $card = $btn.closest('.andreani-detail__card');
        const $form = $card.find('.andreani-recipient-form');
        if (!$form.length) return;
        const isEditing = $form.hasClass('andreani-recipient-form--editing');
        if (isEditing) {
          $form.removeClass('andreani-recipient-form--editing');
          $form.find('input').prop('disabled', true).attr('disabled', 'disabled');
          self.resetRecipientHints($form);
        } else {
          $form.addClass('andreani-recipient-form--editing');
          $form.find('input').prop('disabled', false).removeAttr('disabled');
          const $firstEmpty = $form.find('input').filter(function() { return !this.value; }).first();
          ($firstEmpty.length ? $firstEmpty : $form.find('input').first()).trigger('focus');
        }
      });

      $(document).on('input', '.andreani-recipient-form input', function() {
        const $input = $(this);
        if (!$input.attr('aria-invalid')) return;
        $input.removeAttr('aria-invalid');
        const field = $input.attr('name');
        const $hint = $input.closest('.andreani-recipient-form').find('[data-hint-for="' + field + '"]');
        const original = $hint.data('original-text');
        if (original !== undefined) {
          $hint.text(original);
        }
      });

      $(document).on('click', '.andreani-download-label:not([disabled])', function(e) {
        e.preventDefault();
        const $btn = $(this);
        if ($btn.data('loading')) return;

        self.ajaxAction($btn, {
          action: $btn.data('action') || 'andreani_get_etiqueta',
          nonce: $btn.data('nonce') || self.config.nonce_etiqueta,
          loading: self.t('label_loading'),
          success: self.t('label_success'),
          error: self.t('label_error'),
          onSuccess: (res) => res.data?.pdf && self.downloadFile(res.data.pdf, res.data.filename, 'pdf')
        });
      });

    },

    /* --- Copy Events --- */
    bindCopyEvents() {
      $(document).on('click', '.andreani-copy-number, .andreani-copy-click', function() {
        const $el = $(this);
        // Usar attr() en lugar de data() porque jQuery auto-parsea strings JSON
        // a object (y luego se serializan como "[object Object]" al copiar).
        const text = $el.attr('data-tracking') || $el.attr('data-copy-text') || $el.text().trim();
        if (!text) return;

        const copy = (txt) => {
          if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(txt);
          }
          const ta = document.createElement('textarea');
          ta.value = txt;
          ta.style.cssText = 'position:fixed;left:-9999px';
          const previo = document.activeElement;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          if (previo && previo.focus) previo.focus();
          return Promise.resolve();
        };

        copy(text).then(() => {
          let $aviso = $('#andreani-copy-live');
          if (!$aviso.length) {
            $aviso = $('<span id="andreani-copy-live" class="screen-reader-text" role="status" aria-live="polite"></span>').appendTo(document.body);
          }
          $aviso.text('');
          setTimeout(() => $aviso.text($el.attr('data-copied') || 'Copiado'), 50);

          $el.addClass('copied');
          setTimeout(() => $el.removeClass('copied'), 1500);
        });
      });

      // Keyboard support para .andreani-copy-click con role="button" (e.g. code cards
      // de shortcodes en settings → Checkout → modo Manual). Enter o Space disparan
      // el click — así son accesibles via teclado.
      $(document).on('keydown', '.andreani-copy-click[role="button"]', function(e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          $(this).trigger('click');
        }
      });
    },

    /* --- Error Tooltips & Copy --- */
    bindErrorTooltips() {
      const copyText = (txt, $btn) => {
        const doCopy = () => {
          if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(txt);
          }
          const ta = document.createElement('textarea');
          ta.value = txt;
          ta.style.cssText = 'position:fixed;left:-9999px';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          return Promise.resolve();
        };
        doCopy().then(() => {
          $btn.addClass('copied');
          const orig = $btn.text();
          $btn.text('Copiado');
          setTimeout(() => {
            $btn.removeClass('copied');
            $btn.text(orig);
          }, 1500);
        });
      };

      // Metabox error toggle
      $(document).on('click', '.andreani-metabox__error-toggle', function(e) {
        e.preventDefault();
        $(this).closest('.andreani-metabox__error').toggleClass('andreani-metabox__error--collapsed andreani-metabox__error--expanded');
      });

      $(document).on('click', '.andreani-metabox__error-copy', function(e) {
        e.preventDefault();
        const $btn = $(this);
        copyText($btn.attr('data-copy-text'), $btn);
      });

      // attr() (no data()) — jQuery auto-parsea strings JSON y luego al copiar se
      // serializan como "[object Object]".
      $(document).on('click', '.andreani-error-trigger', function(e) {
        e.preventDefault();
        e.stopPropagation();
        const $btn    = $(this);
        const message = $btn.attr('data-error-message') || '';
        const body    = $btn.attr('data-error-body') || '';
        const payload = $btn.attr('data-error-payload') || '';
        const $modal  = $('#andreani-error-modal');
        if (!$modal.length) return;

        $('#andreani-error-modal-message').text(message);
        $('#andreani-error-modal-body').text(body || '—');
        $('#andreani-error-modal-copy').attr('data-copy-text', payload);

        $modal.find('.andr-tabs__item')
          .removeClass('andr-tabs__item--active')
          .attr('aria-selected', 'false');
        $modal.find('.andr-tabs__item[data-tab="mensaje"]')
          .addClass('andr-tabs__item--active')
          .attr('aria-selected', 'true');
        $modal.find('.andr-tabs__panel').removeClass('andr-tabs__panel--active');
        $modal.find('.andr-tabs__panel[data-panel="mensaje"]').addClass('andr-tabs__panel--active');

        // Si no hay body, ocultar la solapa "Request".
        $modal.find('.andr-tabs__item[data-tab="request"]').toggle(!!body);

        $modal.show();
        if (typeof AndreaniShipments !== 'undefined' && typeof AndreaniShipments.centerModal === 'function') {
          AndreaniShipments.centerModal($modal);
        }
      });
    },

    /* --- Modal Events --- */
    bindModalEvents() {
      this.initDraggableModals();

      const $errorModal = $('#andreani-error-modal');
      if ($errorModal.length) {
        $errorModal.on('click', '.andr-modal__backdrop, .andr-modal__close, .andreani-modal__backdrop, .andreani-modal__close', () => $errorModal.hide());
      }

      $(document).on('keydown', (e) => {
        if (e.key === 'Escape') {
          if ($errorModal.is(':visible')) $errorModal.hide();
        }
      });
    },

    /* --- Export Button --- */
    bindExportButton() {
      const self = this;
      const $btn = $('#andreani-export-excel');
      if (!$btn.length) return;

      $btn.on('click', function(e) {
        e.preventDefault();
        if ($btn.prop('disabled')) return;

        const params = new URLSearchParams(window.location.search);
        $btn.prop('disabled', true);
        const release = AndreaniLoader.busy(self.t('export_loading'));

        $.post(self.config.ajax_url || ajaxurl, {
          action: 'andreani_export_shipments',
          nonce: self.config.nonce_export,
          andreani_status: params.get('andreani_status') || '',
          andreani_service: params.get('andreani_service') || '',
          client_type: params.get('client_type') || '',
          search: params.get('s') || '',
          andreani_date_from: params.get('andreani_date_from') || '',
          andreani_date_to: params.get('andreani_date_to') || ''
        })
        .done((res) => {
          if (res.success && res.data.csv) {
            self.downloadFile(res.data.csv, res.data.filename, 'csv');
            self.showNotice($btn, `${self.t('export_success')} (${res.data.count} envíos)`, 'success');
          } else {
            self.showNotice($btn, res.data?.message || self.t('export_error'), 'error');
          }
        })
        .fail(() => self.showNotice($btn, self.t('network_error'), 'error'))
        .always(() => {
          $btn.prop('disabled', false);
          release();
        });
      });
    },

    /* --- Draggable Modals --- */
    initDraggableModals() {
      const self = this;

      $('.andr-modal__header[data-draggable="true"], .andreani-modal__header[data-draggable="true"]').each(function() {
        const $header = $(this);
        const $container = $header.closest('.andr-modal__container');

        let isDragging = false;
        let startX, startY, startLeft, startTop;

        $header.on('mousedown', function(e) {
          if ($(e.target).closest('.andr-modal__close, .andreani-modal__close').length) return;

          isDragging = true;
          $container.addClass('andr-modal__container--dragging');

          const rect = $container[0].getBoundingClientRect();
          startX = e.clientX;
          startY = e.clientY;
          startLeft = rect.left;
          startTop = rect.top;

          e.preventDefault();
        });

        $(document).off('mousemove.andreaniDrag mouseup.andreaniDrag');

        $(document).on('mousemove.andreaniDrag', function(e) {
          if (!isDragging) return;

          const deltaX = e.clientX - startX;
          const deltaY = e.clientY - startY;

          let newLeft = startLeft + deltaX;
          let newTop = startTop + deltaY;

          // Clamp al viewport para que no se pueda arrastrar fuera de la ventana.
          const maxLeft = window.innerWidth - $container.outerWidth();
          const maxTop = window.innerHeight - $container.outerHeight();

          newLeft = Math.max(0, Math.min(newLeft, maxLeft));
          newTop = Math.max(0, Math.min(newTop, maxTop));

          $container.css({
            left: newLeft + 'px',
            top: newTop + 'px',
            transform: 'none',
            position: 'fixed'
          });
        });

        $(document).on('mouseup.andreaniDrag', function() {
          if (isDragging) {
            isDragging = false;
            $container.removeClass('andr-modal__container--dragging');
          }
        });
      });
    },

    centerModal($modal) {
      const $container = $modal.find('.andr-modal__container');
      const windowWidth = window.innerWidth;
      const windowHeight = window.innerHeight;
      const modalWidth = $container.outerWidth();
      const modalHeight = $container.outerHeight();

      const left = Math.max(0, (windowWidth - modalWidth) / 2);
      const top = Math.max(40, (windowHeight - modalHeight) / 2 - 50);

      $container.css({
        position: 'fixed',
        left: left + 'px',
        top: top + 'px',
        transform: 'none'
      });
    },

    handleRecipientFormSubmit($form) {
      const self = this;
      if ($form.data('loading')) {
        return;
      }

      const orderId = $form.data('order-id');
      const url = $form.data('ajax-url') || this.config.ajax_url || ajaxurl;
      const nonce = $form.data('nonce');
      if (!orderId || !nonce) {
        return;
      }

      $form.find('.andreani-recipient-form__hint').each(function() {
        const $hint = $(this);
        if ($hint.data('original-text') === undefined) {
          $hint.data('original-text', $hint.text());
        }
      });

      const fields = {
        phone: $form.find('[name="phone"]').val()?.trim() || '',
        dni: $form.find('[name="dni"]').val()?.trim() || ''
      };

      this.resetRecipientHints($form);

      const errors = this.validateRecipientFields(fields);
      if (Object.keys(errors).length > 0) {
        this.showRecipientErrors($form, errors);
        return;
      }

      const $submit = $form.find('.andreani-recipient-form__submit');
      const $feedback = $form.find('.andreani-recipient-form__feedback');
      $form.data('loading', true);
      $submit.prop('disabled', true);
      const release = AndreaniLoader.busy(this.t('retry_loading'));
      $feedback.removeClass('andreani-recipient-form__feedback--success andreani-recipient-form__feedback--error').text('');

      const rollback = self.snapshotRow(orderId);
      self.applyOptimistic(orderId, {
        status: { class: 'pending', label: self.t('retry_loading') }
      });

      $.post(url, {
        action: 'andreani_update_recipient_and_retry',
        nonce: nonce,
        order_id: orderId,
        phone: fields.phone,
        dni: fields.dni
      })
        .done((res) => {
          if (res.success) {
            $feedback.addClass('andreani-recipient-form__feedback--success').text(res.data?.message || self.t('retry_success'));
            if (res.data?.row_html) {
              self.updateRow(orderId, res.data.row_html);
            }
          } else {
            if (rollback) rollback();
            if (res.data?.errors) {
              self.showRecipientErrors($form, res.data.errors);
            }
            $feedback.addClass('andreani-recipient-form__feedback--error').text(res.data?.message || self.t('retry_error'));
          }
        })
        .fail(() => {
          if (rollback) rollback();
          $feedback.addClass('andreani-recipient-form__feedback--error').text(self.t('network_error'));
        })
        .always(() => {
          $form.data('loading', false);
          $submit.prop('disabled', false);
          release();
        });
    },

    validateRecipientFields(fields) {
      const errors = {};
      if (!fields.phone) {
        errors.phone = this.t('recipient_phone_required') || 'El teléfono es obligatorio.';
      } else if (fields.phone.replace(/\D/g, '').length < 8) {
        errors.phone = this.t('recipient_phone_invalid') || 'El teléfono debe tener al menos 8 dígitos.';
      }
      if (!fields.dni) {
        errors.dni = this.t('recipient_dni_required') || 'El DNI/CUIT es obligatorio.';
      } else {
        const dniDigits = fields.dni.replace(/\D/g, '').length;
        if (dniDigits < 7 || dniDigits > 11) {
          errors.dni = this.t('recipient_dni_invalid') || 'El DNI/CUIT debe tener entre 7 y 11 dígitos.';
        }
      }
      return errors;
    },

    showRecipientErrors($form, errors) {
      Object.keys(errors).forEach((field) => {
        const $hint = $form.find('.andreani-recipient-form__hint[data-hint-for="' + field + '"]');
        const $input = $form.find('[name="' + field + '"]');
        $hint.text(errors[field]);
        $input.attr('aria-invalid', 'true');
      });
      const firstField = Object.keys(errors)[0];
      $form.find('[name="' + firstField + '"]').trigger('focus');
    },

    resetRecipientHints($form) {
      $form.find('input').removeAttr('aria-invalid');
      $form.find('.andreani-recipient-form__hint').each(function() {
        const $hint = $(this);
        const original = $hint.data('original-text');
        if (original !== undefined) {
          $hint.text(original);
        }
      });
    },

    ajaxAction($btn, opts) {
      const orderId = $btn.data('order-id');
      const url = $btn.data('ajax-url') || this.config.ajax_url || ajaxurl;
      if (!orderId) return;

      $btn.data('loading', true).prop('disabled', true);
      const release = AndreaniLoader.busy(opts.loading);

      $.post(url, { action: opts.action, nonce: opts.nonce, order_id: orderId })
        .done((res) => {
          if (res.success) {
            this.showNotice($btn, res.data?.message || opts.success, 'success');
            opts.onSuccess?.(res);
          } else {
            opts.onFail?.(res);
            this.showNotice($btn, res.data?.message || opts.error, res.data?.type || 'error');
          }
        })
        .fail(() => {
          opts.onFail?.();
          this.showNotice($btn, this.t('network_error'), 'error');
        })
        .always(() => {
          $btn.data('loading', false).prop('disabled', false);
          release();
        });
    },

    reloadAfterSuccess($btn, rowHtml) {
      // Reemplazo inmediato del row con HTML server-rendered: es idempotente con la
      // actualización optimista ya aplicada al click, así que no hace falta delay.
      if (rowHtml) {
        this.updateRow($btn.data('order-id'), rowHtml);
      } else if (typeof AndreaniTableLoader !== 'undefined' && AndreaniTableLoader.loadTable) {
        AndreaniTableLoader.loadTable();
      } else {
        location.reload();
      }
    },

    /**
     * Toma snapshot del row + detail-row actuales para poder hacer rollback.
     * Retorna funcion que restaura el HTML al estado anterior. Si no hay row,
     * retorna null.
     */
    snapshotRow(orderId) {
      const $row = $(`tr[data-order-id="${orderId}"]`);
      const $detail = $(`tr.andreani-detail-row[data-detail-for="${orderId}"]`);
      if (!$row.length) return null;

      const rowHtml = $row[0].outerHTML;
      const detailHtml = $detail.length ? $detail[0].outerHTML : '';
      const wasExpanded = $row.hasClass('andreani-row--expanded');
      const self = this;

      return () => {
        const $current = $(`tr[data-order-id="${orderId}"]`);
        const $currentDetail = $(`tr.andreani-detail-row[data-detail-for="${orderId}"]`);
        if (!$current.length) return;

        $currentDetail.remove();
        $current.replaceWith(rowHtml);

        if (detailHtml) {
          $(`tr[data-order-id="${orderId}"]`).after(detailHtml);
        }

        if (wasExpanded) {
          $(`tr[data-order-id="${orderId}"]`).addClass('andreani-row--expanded');
          $(`tr.andreani-detail-row[data-detail-for="${orderId}"]`).addClass('andreani-detail-row--visible');
          if (typeof window.AndreaniRowExpander !== 'undefined') {
            window.AndreaniRowExpander.currentExpandedId = orderId;
          }
        }

        self.bindCopyEvents();
      };
    },

    /**
     * Aplica cambios visuales optimistas a un row (sin esperar al server).
     * @param {string|number} orderId
     * @param {object} changes
     *   - status:        { class: 'shipped|ready|awaiting|error|pending', label: 'Enviado' }
     *   - tracking:      string (display de la columna seguimiento). String vacio = "-".
     *   - hideActions:   array de classnames de botones a ocultar (.andreani-retry, etc)
     *   - showActions:   array de classnames a mostrar
     */
    applyOptimistic(orderId, changes) {
      const $row = $(`tr[data-order-id="${orderId}"]`);
      if (!$row.length || !changes) return;

      if (changes.status) {
        const $status = $row.find('.andr-status').first();
        if ($status.length) {
          $status
            .attr('class', `andr-status andr-status--${changes.status.class}`)
            .text(changes.status.label);
        }
      }

      if (typeof changes.tracking !== 'undefined') {
        const $cell = $row.find('td.column-tracking');
        if ($cell.length) {
          if (changes.tracking) {
            const safe = escapeAttr(changes.tracking);
            $cell.html(`<code class="andreani-tracking-code andreani-copy-click" data-tracking="${safe}" title="Click para copiar">${safe}</code>`);
          } else {
            $cell.html('<span class="andreani-tracking--empty">-</span>');
          }
        }
      }

      if (Array.isArray(changes.hideActions)) {
        changes.hideActions.forEach((cls) => {
          const sel = cls.charAt(0) === '.' ? cls : `.${cls}`;
          $row.find(sel).hide();
        });
      }
      if (Array.isArray(changes.showActions)) {
        changes.showActions.forEach((cls) => {
          const sel = cls.charAt(0) === '.' ? cls : `.${cls}`;
          $row.find(sel).show();
        });
      }
    },

    updateRow(orderId, rowHtml) {
      const $row = $(`tr[data-order-id="${orderId}"]`);
      if (!$row.length || !rowHtml) return;

      // El single_row del PHP genera <tr>+<tr.andreani-detail-row>. Si reemplazamos solo
      // el <tr>, el detail-row hermano queda stale. Lo removemos antes y re-aplicamos
      // el estado de expansion si correspondia.
      const $oldDetail = $(`tr.andreani-detail-row[data-detail-for="${orderId}"]`);
      const wasExpanded = $row.hasClass('andreani-row--expanded');

      $oldDetail.remove();
      $row.replaceWith(rowHtml);

      if (wasExpanded) {
        const $newRow = $(`tr[data-order-id="${orderId}"]`);
        const $newDetail = $(`tr.andreani-detail-row[data-detail-for="${orderId}"]`);
        $newRow.addClass('andreani-row--expanded');
        $newDetail.addClass('andreani-detail-row--visible');
        if (typeof window.AndreaniRowExpander !== 'undefined') {
          window.AndreaniRowExpander.currentExpandedId = orderId;
        }
      }

      this.bindCopyEvents();
    },

    downloadFile(data, filename, type) {
      try {
        let blob;
        if (type === 'pdf') {
          const binary = atob(data.replace(/^data:application\/pdf;base64,/, ''));
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          blob = new Blob([bytes], { type: 'application/pdf' });
          filename = (filename || 'etiqueta.pdf').replace(/[^a-zA-Z0-9_.-]/g, '_');
        } else {
          blob = new Blob([data], { type: 'text/csv;charset=utf-8;' });
          filename = filename || 'andreani-envios.csv';
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
      } catch (e) {
        console.error('Andreani: Download error', e);
      }
    },

    showNotice($el, message, type) {
      // Modales: el notice queda DENTRO del modal (scopea el feedback al flow).
      // OJO: solo si el $el sigue en el DOM. Si el botón disparador fue reemplazado
      // por un rollback optimista, $el ya no está dentro de ningún modal.
      const $modalBody = ($el && $el.length && jQuery.contains(document, $el[0]))
        ? $el.closest('.andr-modal__body, .andreani-modal__body')
        : $();
      if ($modalBody.length) {
        $modalBody.find('.andreani-temp-notice').remove();
        const $modalNotice = $(`<div class="notice notice-${type || 'info'} andreani-temp-notice is-dismissible"><p>${escapeHtml(message)}</p></div>`);
        $modalNotice.append($('<button type="button" class="notice-dismiss">').on('click', () => $modalNotice.fadeOut(function() { $(this).remove(); })));
        $modalBody.prepend($modalNotice);
        if (type !== 'error') {
          setTimeout(() => $modalNotice.fadeOut(function() { $(this).remove(); }), 5000);
        }
        return;
      }

      // Slot admin estándar: container dedicado como hijo directo del wrap de
      // envíos, justo después de <hr class="wp-header-end">. Lo buscamos por
      // selector documental (no dependemos del $el). El motivo: el botón retry
      // hace optimistic + rollback, y al fallar el rollback reemplaza el <tr>
      // ANTES de que llegue acá. El $el original ya no está en el DOM, entonces
      // $el.closest('.wrap') devuelve vacío y el notice cae a fallbacks raros
      // (que pueden terminar pintándolo dentro del card de error del detalle).
      const $wrap = $('.andreani-shipments-wrap').first();
      if (!$wrap.length) {
        if (typeof AndreaniAdmin !== 'undefined') AndreaniAdmin.showNotice(message, type);
        return;
      }

      let $noticeContainer = $wrap.children('.andreani-notices-container').first();
      if (!$noticeContainer.length) {
        $noticeContainer = $('<div class="andreani-notices-container"></div>');
        const $headerEnd = $wrap.children('.wp-header-end').first();
        if ($headerEnd.length) {
          $headerEnd.after($noticeContainer);
        } else {
          $wrap.prepend($noticeContainer);
        }
      }

      $noticeContainer.find('.andreani-temp-notice').remove();
      const $notice = $(`<div class="notice notice-${type || 'info'} andreani-temp-notice is-dismissible"><p>${escapeHtml(message)}</p></div>`);
      $notice.append($('<button type="button" class="notice-dismiss">').on('click', () => $notice.fadeOut(function() { $(this).remove(); })));
      $noticeContainer.append($notice);

      // Los errores quedan visibles hasta que el user los cierre (igual que
      // AndreaniAdmin.showNotice). Info/success/warning se auto-cierran a los 5s.
      if (type !== 'error') {
        setTimeout(() => $notice.fadeOut(function() { $(this).remove(); }), 5000);
      }
    },

    escapeHtml: escapeHtml,

    t(key) {
      return this.config.i18n?.[key] || key;
    }
  };

  /* ========================================
   * INFO BOX — card expandible/colapsable
   * ======================================== */
  const AndreaniInfoBox = {

    init() {
      this.initConditionalVisibility();
      this.bindToggle();
    },

    /**
     * Evalúa la visibilidad condicional de cada info box.
     * Soporta dos mecanismos:
     *   1. data-show-when-field / data-show-when-value — observa un <select> de WC settings
     *      (el id del field en WC es woocommerce_{method_id}_{field_key}).
     *   2. data-show-when-checkbox — observa un checkbox por clase CSS (para campos custom
     *      como .andreani-cotizador-enabled que no son fields WC estándar).
     */
    initConditionalVisibility() {
      const self = this;

      $('.andreani-info-box-wrapper').each(function() {
        const $row = $(this);
        const watchField    = $row.data('show-when-field');
        const watchValue    = $row.data('show-when-value');
        const watchCheckbox = $row.data('show-when-checkbox');

        if (watchField) {
          // Buscar el field WC por sufijo de nombre o id (WC genera ids como woocommerce_{id}_{key})
          const $watched = $('[name$="_' + watchField + '"], [id$="_' + watchField + '"]').first();
          if (!$watched.length) return;

          const updateVisibility = () => {
            const currentValue = $watched.val();
            const shouldShow = (currentValue === String(watchValue));
            self.setRowVisibility($row, shouldShow);
          };

          $watched.on('change', updateVisibility);
          // Forzar evaluación inicial (el PHP puede haber puesto data-hidden="true" como seguridad)
          updateVisibility();
        } else if (watchCheckbox) {
          // Mecanismo alternativo: checkbox por clase CSS (ej: .andreani-cotizador-enabled)
          const $watched = $('.' + watchCheckbox).first();
          if (!$watched.length) return;

          const updateVisibilityCheckbox = () => {
            const shouldShow = $watched.is(':checked');
            self.setRowVisibility($row, shouldShow);
          };

          $watched.on('change', updateVisibilityCheckbox);
          // Evaluación inicial (el PHP ya calculó el estado, pero sincronizamos por si acaso)
          updateVisibilityCheckbox();
        }
      });
    },

    /**
     * Muestra u oculta la fila del info box y, cuando se muestra,
     * abre el box si data-initial-open="true".
     *
     * @param {jQuery} $row      La fila .andreani-info-box-wrapper
     * @param {boolean} shouldShow Verdadero si debe ser visible
     */
    setRowVisibility($row, shouldShow) {
      $row.attr('data-hidden', !shouldShow);

      if (shouldShow) {
        const $box = $row.find('.andreani-info-box');
        // Si el PHP indicó que debe abrirse al hacerse visible, aplicarlo
        if ($box.data('initial-open') === true || $box.attr('data-initial-open') === 'true') {
          $box.attr('data-open', 'true');
          $row.find('.andreani-info-box__header').attr('aria-expanded', 'true');
        }
      }
    },

    /**
     * Toggle expand/collapse al hacer click en el header del info box.
     * Usa delegación para soportar boxes generados dinámicamente.
     */
    bindToggle() {
      $(document).on('click', '.andreani-info-box__header', function() {
        const $box   = $(this).closest('.andreani-info-box');
        const isOpen = $box.attr('data-open') === 'true';
        $box.attr('data-open', !isOpen);
        $(this).attr('aria-expanded', !isOpen);
      });
    }

  };

  /**
   * AndreaniTabs — solapas horizontales (.andr-tabs).
   * Persistencia: localStorage por data-tabs (id único).
   */
  const AndreaniTabs = {
    init() {
      $(document).on('click', '.andr-tabs__item', function() {
        const $btn = $(this);
        const $tabs = $btn.closest('.andr-tabs');
        const target = $btn.attr('data-tab');
        if (!target) return;

        $tabs.find('.andr-tabs__item')
          .removeClass('andr-tabs__item--active')
          .attr('aria-selected', 'false');
        $btn.addClass('andr-tabs__item--active').attr('aria-selected', 'true');

        $tabs.find('.andr-tabs__panel').removeClass('andr-tabs__panel--active');
        $tabs.find('[data-panel="' + target + '"]').addClass('andr-tabs__panel--active');

        const tabsId = $tabs.attr('data-tabs');
        if (tabsId && window.localStorage) {
          try { localStorage.setItem('andr-tabs-' + tabsId, target); } catch (e) {}
        }
      });

      // Soporta navegación cross-tab desde botones de empty-states/CTAs:
      // <button data-goto-tab="cuenta"> dispara el click del tab correspondiente.
      $(document).on('click', '[data-goto-tab]', function(e) {
        e.preventDefault();
        const target = $(this).attr('data-goto-tab');
        if (!target) return;
        const $tabs = $(this).closest('.andr-tabs').length
          ? $(this).closest('.andr-tabs')
          : $('.andr-tabs').first();
        $tabs.find('.andr-tabs__item[data-tab="' + target + '"]').trigger('click');
      });

      $('.andr-tabs[data-tabs]').each(function() {
        const $tabs = $(this);
        const tabsId = $tabs.attr('data-tabs');
        if (!tabsId || !window.localStorage) return;
        let saved;
        try { saved = localStorage.getItem('andr-tabs-' + tabsId); } catch (e) { return; }
        if (saved && $tabs.find('[data-tab="' + saved + '"]').length) {
          $tabs.find('[data-tab="' + saved + '"]').trigger('click');
        }
      });

      const anchor = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
      const $panel = anchor ? $(anchor).closest('[data-panel]') : $();
      if ($panel.length) {
        $panel.closest('.andr-tabs').find('.andr-tabs__item[data-tab="' + $panel.attr('data-panel') + '"]').trigger('click');
        anchor.scrollIntoView({ block: 'start' });
      }
    }
  };

  /**
   * AndreaniGrid — stats bar + filtros de la tabla de envíos.
   *  - .andreani-stat-card[data-status-filter] (mutuamente exclusivos)
   * Sincroniza con AndreaniTableLoader vía los inputs de fecha y las casillas de las pills.
   */
  const AndreaniGrid = {
    init() {
      const $wrap = $('.andreani-shipments-wrap');
      if (!$wrap.length) return;

      this.bindStatCards();

      this.syncFromUrl();
    },

    syncFromUrl() {
      const params = new URLSearchParams(window.location.search);

      const statusRaw = params.get('andreani_status') || '';
      const statusAlias = (window.andreani_admin || {}).status_aliases || {};
      const marcar = (grupo, valor) => $('[data-filter-check="' + grupo + '"]').filter(function () { return this.value === valor; }).prop('checked', true);
      statusRaw.split(',').map(s => s.trim()).filter(Boolean).forEach(s => {
        (statusAlias[s] || [s]).forEach(valor => marcar('status', valor));
      });
      String(params.get('andreani_service') || '').split(',').filter(Boolean).forEach(valor => marcar('service', valor));

      $('input[name="andreani_date_from"]').val(params.get('andreani_date_from') || '');
      $('input[name="andreani_date_to"]').val(params.get('andreani_date_to') || '');
    },

    bindStatCards() {
      const self = this;

      $(document).on('click', '.andreani-stat-card[data-status-filter]', function(e) {
        e.preventDefault();
        const $card = $(this);
        const filter = $card.data('status-filter') || '';
        const wasActive = $card.hasClass('andreani-stat-card--active');

        // Mutuamente excluyentes: limpiar todas las cards
        $('.andreani-stat-card').removeClass('andreani-stat-card--active').attr('aria-pressed', 'false');

        // Mapeo: "not_created" en la card === '' (vacio) en el server porque el filtro
        // server-side de status no tiene una opcion explicita "pendiente". Pendientes = sin
        // _order_andreani_created y sin _andreani_last_error. Lo aproximamos enviando
        // andreani_status='' y dejando que el conteo de la stats bar haga la diferencia.
        // Para "Pendientes" usamos el chip dedicado (data-quick-filter="pending") que SI
        // setea andreani_status='not_created' (no existe en server, asi que cae a "todos");
        // la solucion definitiva queda anotada para una proxima fase.
        let serverStatus = '';
        if (!wasActive) {
          $card.addClass('andreani-stat-card--active').attr('aria-pressed', 'true');
          // Las stat cards que SI tienen contraparte server-side: success / shipped / error
          if (filter === 'success' || filter === 'shipped' || filter === 'error') {
            serverStatus = filter;
          }
          // 'not_created' lo dejamos vacio: el server no soporta ese filtro hoy,
          // pero el highlight de la card persiste para feedback visual.
        }

        // Forzar reload del table loader con el nuevo status
        if (window.AndreaniTableLoader && AndreaniTableLoader.loadTable) {
          AndreaniTableLoader.loadTable({ andreani_status: serverStatus });
        }
      });
    },

    computeExtraParams() {
      const elegidos = (grupo) => $('[data-filter-check="' + grupo + '"]:checked').map(function () { return this.value; }).get().join(',');

      return {
        andreani_date_from: $('input[name="andreani_date_from"]').val() || '',
        andreani_date_to: $('input[name="andreani_date_to"]').val() || '',
        andreani_status: elegidos('status'),
        andreani_service: elegidos('service')
      };
    },

    resetAll() {
      $('[data-filter-check]').prop('checked', false);
      $('input[name="andreani_date_from"]').val('');
      $('input[name="andreani_date_to"]').val('');
      $('input[name="s"]').val('');
      AndreaniDateRange.sync();

      if (window.AndreaniTableLoader && AndreaniTableLoader.loadTable) {
        AndreaniTableLoader.loadTable({
          andreani_status: '',
          andreani_service: '',
          s: '',
          andreani_date_from: '',
          andreani_date_to: ''
        });
      }
    }
  };

  const AndreaniOrderPacking = {
    cache: {},
    pending: {},

    init() {
      $(document).on('click', '.andreani-detail__tabs .andr-tabs__item[data-tab="armado"]', (e) => {
        const orderId = String($(e.currentTarget).closest('.andreani-detail').data('order-id') || '');
        if (orderId) this.load(orderId);
      });
    },

    config() {
      return window.andreani_admin || {};
    },

    text(key) {
      return (this.config().i18n || {})[key] || '';
    },

    $body(orderId) {
      return $('.andreani-detail__packing[data-packing-order="' + orderId + '"] [data-andr="packing-body"]');
    },

    load(orderId) {
      const $body = this.$body(orderId);
      if (!$body.length) return;

      if (this.cache[orderId]) {
        this.paint($body, this.cache[orderId]);
        return;
      }

      if (this.pending[orderId]) return;
      this.pending[orderId] = true;

      const config = this.config();
      AndreaniLoader.show($body, { size: 'sm', text: this.text('packing_loading') });

      $.post(config.ajax_url || ajaxurl, {
        action:   'andreani_order_packing',
        nonce:    config.nonce_order_packing,
        order_id: orderId,
      })
        .done((res) => {
          const ok = !!(res && res.success && res.data);
          if (ok) this.cache[orderId] = res.data;
          AndreaniLoader.hide(this.$body(orderId), () => (ok ? this.paint(this.$body(orderId), res.data) : this.fail(orderId)));
        })
        .fail(() => AndreaniLoader.hide(this.$body(orderId), () => this.fail(orderId)))
        .always(() => { delete this.pending[orderId]; });
    },

    fail(orderId) {
      this.$body(orderId).html('<p class="andr-packing__hint">' + escapeHtml(this.text('packing_error')) + '</p>');
    },

    paint($body, data) {
      const config = this.config();
      const preview = window.AndreaniBoxPreview;
      preview.configure($.extend({}, config.box_preview, { i18n: (config.i18n || {}).dispatch || {} }));

      const missing = data.missing || [];
      const packages = data.packages || [];

      if (missing.length) {
        $body.html(missing.map((m) => '<p class="andr-packing__missing">'
          + escapeHtml(preview.fill(this.text('packing_missing'), m.name))
          + (m.url ? ' · <a href="' + escapeAttr(m.url) + '">' + escapeHtml(this.text('packing_complete')) + '</a>' : '')
          + '</p>').join(''));
        return;
      }

      if (!packages.length) {
        $body.html('<p class="andr-packing__hint">' + escapeHtml(this.text('packing_empty')) + '</p>');
        return;
      }

      const weight = preview.weightText;
      const totalKg = packages.reduce((acc, p) => acc + p.kg * (p.count || 1), 0);
      const labels = data.labels || data.total || packages.length;
      const items = data.items || [];
      const same = items.length === 1;
      const chip = (icon, label) => '<span class="andr-packing__chip">' + icon + escapeHtml(label) + '</span>';
      const countChip = !same || data.units > 1
        ? chip('', preview.fill(this.text(same ? 'packing_count_units' : 'packing_count_products'), preview.fmt(same ? data.units : items.length)))
        : '';
      const weightChip = chip('', preview.fill(this.text('packing_weight'), weight(totalKg)));
      const service = (kind) => chip(preview.serviceIcon(kind), this.text(kind === 'bigger' ? 'packing_service_bigger' : 'packing_service_pack'));
      const bagIcon = '<svg class="andr-packing__pkg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true"><rect x="5.5" y="2.5" width="13" height="19" rx="1.5"/><line x1="5.5" y1="7.5" x2="18.5" y2="7.5"/><line x1="9" y1="5" x2="15" y2="5"/><line x1="5.5" y1="19" x2="18.5" y2="19"/></svg>';
      const boxIcon = '<svg class="andr-packing__pkg-icon" data-andr-icon="box" width="20" height="20" aria-hidden="true"></svg>';
      const pkgRow = (label, bag, tip) => '<p class="andr-packing__pkg"' + (tip ? ' title="' + escapeAttr(tip) + '"' : '') + '>' + (bag ? bagIcon : boxIcon) + '<span>' + escapeHtml(label) + '</span></p>';
      const contents = () => {
        const shown = items.slice(0, 3).map((i) => '<li>' + escapeHtml(preview.fmt(i.quantity) + ' × ' + i.name)
          + (i.assigned ? '<small class="andr-packing__sub">' + escapeHtml(preview.assignedText(i.assigned)) + '</small>' : '') + '</li>');
        if (items.length > 3) shown.push('<li class="andr-packing__more">' + escapeHtml(preview.fill(this.text('packing_more'), items.length - 3)) + '</li>');
        return '<ul class="andr-packing__items">' + shown.join('') + '</ul>';
      };

      let boxes;
      let text;
      let stack = false;

      const pack = data.bigger ? null : preview.packed(packages, true);
      const info = pack ? pack.info : null;
      const own = packages.some((p) => p.fixed);
      const advice = pack ? (own ? null : preview.boxAdvice(packages, { storeBox: data.store_box })) : null;

      if (advice && advice.box) {
        const bag = advice.box.type === 'bolsa';
        boxes = preview.boxPiece(advice.box);
        text = '<p class="andr-packing__title">' + escapeHtml(this.text(bag ? 'packing_title_bag' : 'packing_title_one')) + '</p>'
          + pkgRow(preview.useBoxText(advice.box.name), bag, preview.boxDims(advice.box) + ' cm') + contents()
          + '<div class="andr-packing__chips">' + countChip + weightChip + service('paqueteria') + '</div>';
      } else if (info) {
        const fits = info.ok || own;
        boxes = fits ? [{ x: 0, y: 0, z: 0, w: info.w, d: info.d, h: info.h, tape: true, label: true, t: 'kraft' }] : pack.boxes;
        text = '<p class="andr-packing__title">' + escapeHtml(this.text(fits ? 'packing_title_one' : 'packing_title_big_one')) + '</p>'
          + pkgRow(preview.fill(this.text('packing_pkg_suggested'), info.w, info.d, info.h)) + contents()
          + '<div class="andr-packing__chips">' + countChip + weightChip + service(fits ? 'paqueteria' : 'bigger') + '</div>';
      } else {
        stack = true;
        boxes = data.bigger ? preview.separate(preview.sample(packages), 'kraft') : pack.boxes;
        const cards = preview.cards(packages).map((card) => '<li class="andr-packing__card"' + (card.title ? ' title="' + escapeAttr(card.title) + '"' : '') + '><strong>'
          + escapeHtml(card.head) + '</strong><span>' + [card.detail].concat(card.rows || []).filter(Boolean).map(escapeHtml).join('<br>') + '</span></li>');
        const kind = data.bigger ? 'bigger' : 'paqueteria';
        const title = !data.bigger || labels === 1
          ? this.text(data.bigger ? 'packing_title_big_one' : 'packing_title_one')
          : preview.fill(this.text('packing_title_big'), preview.fmt(labels));
        text = '<p class="andr-packing__title">' + escapeHtml(title) + '</p>'
          + '<ul class="andr-packing__cards">' + cards.join('') + '</ul>'
          + '<div class="andr-packing__chips">' + countChip + weightChip + service(kind) + '</div>';
      }

      $body.toggleClass('andr-packing--stack', stack).html('<div class="andr-packing__stage"><svg data-andr="stage" role="img" aria-label="' + escapeAttr(this.text('packing_stage')) + '"></svg></div>'
        + '<div class="andr-packing__text">' + text + '</div>'
        + '<p class="andr-packing__hint">' + escapeHtml(this.text('packing_hint')) + '</p>');

      preview.mountIcons($body.get(0));
      preview.render($body.find('[data-andr="stage"]').get(0), boxes, { W: stack ? 360 : 160, H: stack ? 150 : 140, pad: 8, fit: true });
    },
  };

  /**
   * AndreaniRowExpander — toggle del detail row eager-loaded.
   *
   * El detail row viene ya en el HTML inicial (`<tr class="andreani-detail-row">`)
   * adyacente a cada `<tr data-order-id>`, oculto por CSS. El toggle es 100% client-side:
   * agregamos/quitamos `--visible` y `andreani-row--expanded` y la animación CSS hace
   * el resto. Cero AJAX, expand instantáneo.
   *
   * La row entera es clickeable; excluimos elementos actionables (input/button/a/code)
   * para no robar sus clicks. Tab + Enter/Space toggle desde teclado (tabindex=0 en PHP).
   */
  const AndreaniRowExpander = {
    currentExpandedId: null,

    init() {
      this.bindEvents();
      this.maybeAutoExpand();
    },

    maybeAutoExpand() {
      const params = new URLSearchParams(window.location.search);
      const openId = params.get('open');
      if (!openId) return;
      const self = this;
      setTimeout(() => {
        self.expand(openId);
        const $row = $('tr[data-order-id="' + openId + '"]');
        if ($row.length && $row[0].scrollIntoView) {
          $row[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    },

    bindEvents() {
      const self = this;

      // Selector de elementos actionables que NO deben disparar el toggle.
      // Si el click cayó en alguno (o en un descendiente), lo dejamos pasar.
      const ACTIONABLE = 'input, button, a, code, select, textarea, label, summary, [role="button"], .andreani-copy-click, .andreani-error-trigger, .andreani-error-tooltip';
      $(document).on('click', (e) => {
        if (!$(e.target).closest('.andreani-actions__more').length) $('.andreani-actions__more[open]').prop('open', false);
      });

      // Click en cualquier parte del row del envío (delegado en tbody para
      // sobrevivir a reemplazos AJAX de la tabla).
      $(document).on('click', '.andreani-shipments-wrap tbody tr[data-order-id]', function(e) {
        if ($(e.target).closest(ACTIONABLE).length) {
          return;
        }
        const orderId = String($(this).data('order-id') || '');
        if (!orderId) return;
        self.toggle(orderId);
      });

      // Teclado: Enter/Space sobre el row con tabindex=0 dispara el toggle.
      $(document).on('keydown', '.andreani-shipments-wrap tbody tr[data-order-id]', function(e) {
        if (e.target !== this) {
          // Solo cuando el foco está en el `<tr>` mismo, no en hijos focusables.
          return;
        }
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          const orderId = String($(this).data('order-id') || '');
          if (!orderId) return;
          self.toggle(orderId);
        }
      });
    },

    toggle(orderId) {
      orderId = String(orderId);
      if (this.currentExpandedId === orderId) {
        this.collapse(orderId);
        return;
      }
      if (this.currentExpandedId) {
        this.collapse(this.currentExpandedId);
      }
      this.expand(orderId);
    },

    expand(orderId) {
      orderId = String(orderId);
      const $row = $('tr[data-order-id="' + orderId + '"]');
      const $detailRow = $('tr.andreani-detail-row[data-detail-for="' + orderId + '"]');
      if (!$row.length || !$detailRow.length) return;

      $row.addClass('andreani-row--expanded').attr('aria-expanded', 'true');
      $detailRow.addClass('andreani-detail-row--visible');

      this.currentExpandedId = orderId;
    },

    collapse(orderId) {
      orderId = String(orderId);
      const $row = $('tr[data-order-id="' + orderId + '"]');
      const $detailRow = $('tr.andreani-detail-row[data-detail-for="' + orderId + '"]');

      $row.removeClass('andreani-row--expanded').attr('aria-expanded', 'false');
      $detailRow.removeClass('andreani-detail-row--visible');

      if (this.currentExpandedId === orderId) {
        this.currentExpandedId = null;
      }
    }
  };

  /**
   * Selector de rango de la pill Fecha. Los inputs ocultos guardan lo aplicado;
   * from/to son el borrador del panel.
   */
  const AndreaniDateRange = {
    $root: null,
    from: '',
    to: '',
    preset: '',
    view: null,
    cursor: '',
    pendingFocus: '',

    init() {
      this.$root = $('.andreani-range');
      if (!this.$root.length) return;

      const self = this;
      const $doc = $(document);

      $doc.on('andreani:pill-open', '.andreani-pill[data-pill="date"]', () => this.open());
      $doc.on('click', '[data-range-preset]', function () {
        const key = $(this).data('range-preset');
        const activo = $(this).attr('aria-pressed') === 'true';
        const range = activo ? { from: '', to: '' } : self.presetRange(key);
        self.preset = activo ? '' : key;
        self.from = range.from;
        self.to = range.to;
        self.render(true);
        self.commit();
      });
      $doc.on('input change', '[data-range-field]', function (e) { self.typed($(this), e.type === 'change'); });
      $doc.on('keydown', '[data-range-field]', function (e) {
        if (e.key === 'Enter') self.typed($(this), true);
      });
      $doc.on('click', '.andreani-pill[data-pill="date"] [data-pill-done]', () => {
        if (this.from && !this.to && this.cursor === this.from) this.to = this.from;
        this.commit();
      });
      $doc.on('andreani:pills-change', () => this.sync());
      $doc.on('keydown', '[data-range-calendar] a', function (e) { self.keys(e, $(this)); });

      window.matchMedia('(max-width: 782px)').addEventListener('change', () => {
        const $calendar = this.$calendar();
        if (!$calendar.hasClass('hasDatepicker')) return;
        $calendar.datepicker('option', 'numberOfMonths', this.months());
        this.render(true);
      });
    },

    $calendar() {
      return this.$root.find('[data-range-calendar]');
    },

    months() {
      return window.matchMedia('(max-width: 782px)').matches ? 1 : 2;
    },

    iso(date) {
      return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    },

    parse(iso) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      if (!m) return null;
      const date = new Date(+m[1], +m[2] - 1, +m[3]);
      return this.iso(date) === iso ? date : null;
    },

    display(iso) {
      return iso ? iso.split('-').reverse().join('/') : '';
    },

    addDays(date, days) {
      return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
    },

    presetRange(key) {
      const today = new Date();
      const y = today.getFullYear();
      const m = today.getMonth();
      const back = { 'today': 0, 'last-7': 6, 'last-15': 14, 'last-30': 29 };
      let from = today;
      let to = today;

      if (key === 'yesterday') {
        from = to = this.addDays(today, -1);
      } else if (key === 'month') {
        from = new Date(y, m, 1);
      } else if (key === 'last-month') {
        from = new Date(y, m - 1, 1);
        to = new Date(y, m, 0);
      } else {
        from = this.addDays(today, -back[key]);
      }

      return { from: this.iso(from), to: this.iso(to) };
    },

    // Un rango sin "hasta" (URLs guardadas) coincide con el atajo que termina hoy.
    matchPreset(from, to) {
      const today = this.iso(new Date());
      const coincide = (key) => {
        const range = this.presetRange(key);
        return range.from === from && (range.to === to || (to === '' && range.to === today));
      };
      if (this.preset && coincide(this.preset)) return this.preset;

      return this.$root.find('[data-range-preset]').map(function () { return $(this).data('range-preset'); }).get().find(coincide) || '';
    },

    applied() {
      return {
        from: this.$root.find('input[name="andreani_date_from"]').val() || '',
        to: this.$root.find('input[name="andreani_date_to"]').val() || ''
      };
    },

    label() {
      const { from, to } = this.applied();
      if (!from && !to) return '';
      const preset = this.matchPreset(from, to);
      if (preset) return this.$root.find('[data-range-preset="' + preset + '"]').text().trim();
      if (from === to) return this.display(from);

      return (this.display(from) || '…') + ' → ' + (this.display(to) || '…');
    },

    sync() {
      if (!this.$root || !this.$root.length) return;
      const { from, to } = this.applied();
      if (from === this.from && to === this.to) return;
      this.from = from;
      this.to = to;
      this.render(true);
    },

    commit() {
      const { from, to } = this.applied();
      // Dos atajos pueden dar el mismo rango: el chip cambia de nombre sin recargar.
      if (from === this.from && to === this.to) return AndreaniFilters.render();
      this.$root.find('input[name="andreani_date_from"]').val(this.from);
      this.$root.find('input[name="andreani_date_to"]').val(this.to);
      $(document).trigger('andreani:pills-change');
    },

    open() {
      const applied = this.applied();
      this.from = applied.from;
      this.to = applied.to;

      const $calendar = this.$calendar();
      if (!$calendar.hasClass('hasDatepicker')) this.build($calendar);
      this.render(true);
    },

    build($calendar) {
      $calendar.datepicker({
        numberOfMonths: this.months(),
        maxDate: 0,
        beforeShowDay: (date) => this.dayState(date),
        onSelect: (text, inst) => this.pick(new Date(inst.selectedYear, inst.selectedMonth, +inst.selectedDay)),
        onChangeMonthYear: (year, month) => { this.view = new Date(year, month - 1, 1); }
      });

      new MutationObserver(() => this.decorate()).observe($calendar[0], { childList: true, subtree: true });
    },

    dayState(date) {
      const day = this.iso(date);
      const from = this.from || this.to;
      const to = this.to || this.from;
      const classes = [];

      if (from && day >= from && day <= to) classes.push('is-in-range');
      if (from && day === from) classes.push('is-start');
      if (to && day === to) classes.push('is-end');

      return [true, classes.join(' ')];
    },

    pick(date) {
      const day = this.iso(date);
      this.preset = '';
      this.cursor = day;

      if (!this.from || this.to) {
        this.from = day;
        this.to = '';
      } else if (day < this.from) {
        this.to = this.from;
        this.from = day;
      } else {
        this.to = day;
      }

      this.render(false);
      if (this.to) this.commit();
    },

    typed($input, final) {
      const field = $input.data('range-field');
      const text = String($input.val()).trim();
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
      const day = m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : '';
      const valid = text === '' || (!!this.parse(day) && day >= '2000-01-01' && day <= this.iso(new Date()));

      // Mientras se escribe, una fecha a medio tipear todavía no es un error.
      if (!final && (!valid || text.length < 10)) return;
      $input.attr('aria-invalid', valid ? null : 'true');
      if (!valid || this[field] === day) return;

      this[field] = day;
      this.preset = '';
      const invertido = !!(this.from && this.to && this.from > this.to);
      if (invertido) [this.from, this.to] = [this.to, this.from];
      this.render(true, final || invertido ? null : $input[0]);
      if (this.from && this.to) this.commit();
    },

    render(move, skip) {
      const self = this;

      this.$root.find('[data-range-field]').each(function () {
        if (this === skip) return;
        $(this).val(self.display(self[$(this).data('range-field')])).removeAttr('aria-invalid');
      });

      const applied = this.applied();
      const completo = (this.from && this.to) || (this.from === applied.from && this.to === applied.to);
      const preset = completo && (this.from || this.to) ? this.matchPreset(this.from, this.to) : '';
      this.$root.find('[data-range-preset]').each(function () {
        $(this).attr('aria-pressed', String($(this).data('range-preset') === preset));
      });

      const $calendar = this.$calendar();
      if (!$calendar.hasClass('hasDatepicker')) return;

      if (move) {
        const target = this.parse(this.to) || this.parse(this.from) || new Date();
        this.view = new Date(target.getFullYear(), target.getMonth() - (this.months() - 1), 1);
        this.cursor = this.iso(target);
      }
      // setDate redibuja y deja las flechas paradas en el primer mes visible.
      $calendar.datepicker('setDate', this.view);
    },

    decorate() {
      const self = this;
      const $calendar = this.$calendar();

      $calendar.find('.ui-datepicker-prev, .ui-datepicker-next').each(function () {
        const disabled = $(this).hasClass('ui-state-disabled');
        $(this).attr({ role: 'button', href: '#', tabindex: disabled ? -1 : 0, 'aria-disabled': String(disabled), 'aria-label': $(this).text() });
      });

      const $days = $calendar.find('td[data-handler="selectDay"] > a').map(function () {
        const $td = $(this).parent();
        const day = self.iso(new Date(+$td.data('year'), +$td.data('month'), +$(this).text()));
        return $(this).attr({ 'data-day': day, 'aria-label': self.display(day), tabindex: -1 })[0];
      });

      let $current = $days.filter('[data-day="' + this.cursor + '"]');
      if (!$current.length) $current = $days.first();
      $current.attr('tabindex', 0);

      if (this.pendingFocus) {
        const $target = this.pendingFocus === 'day' ? $current : $calendar.find(this.pendingFocus).not('.ui-state-disabled');
        this.pendingFocus = '';
        ($target.length ? $target : $current).trigger('focus');
      }
    },

    keys(e, $link) {
      const arrow = $link.is('.ui-datepicker-prev, .ui-datepicker-next');
      const day = $link.attr('data-day');
      const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if ($link.hasClass('ui-state-disabled')) return;
        this.pendingFocus = arrow ? ($link.hasClass('ui-datepicker-prev') ? '.ui-datepicker-prev' : '.ui-datepicker-next') : 'day';
        if (day) this.cursor = day;
        $link.trigger('click');
        return;
      }

      if (!day || !steps[e.key]) return;
      e.preventDefault();
      const next = this.addDays(this.parse(day), steps[e.key]);
      if (this.iso(next) > this.iso(new Date())) return;
      this.cursor = this.iso(next);

      const $next = this.$calendar().find('[data-day="' + this.cursor + '"]');
      if ($next.length) {
        $link.attr('tabindex', -1);
        $next.attr('tabindex', 0).trigger('focus');
        return;
      }

      this.pendingFocus = 'day';
      this.view = new Date(next.getFullYear(), next.getMonth() - (next < this.view ? 0 : this.months() - 1), 1);
      this.render(false);
    }
  };

  /**
   * Pills de filtro y chips aplicados, compartidos por las grillas. Cada pantalla
   * escucha `andreani:pills-change` y lee las casillas marcadas.
   */
  const AndreaniPills = {
    bound: false,

    init() {
      if (this.bound || !$('.andreani-pill').length) return;
      this.bound = true;

      const self = this;
      const cambio = () => $(document).trigger('andreani:pills-change');

      $(document).on('click', '.andreani-pill > .andreani-filter-trigger', function (e) {
        e.preventDefault();
        const $pill = $(this).parent();
        const abierta = !$pill.children('.andreani-filters-popover').prop('hidden');
        self.close();
        if (!abierta) self.open($pill);
      });

      // En captura: hay handlers que cortan la propagacion y dejarian el panel abierto.
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.andreani-pill')) self.close();
      }, true);

      $(document).on('keydown', (e) => {
        if (e.key !== 'Escape' || !self.abierta()) return;
        e.preventDefault();
        self.close(true);
      });

      $(document).on('click', '[data-pill-done]', () => self.close(true));

      $(document).on('click', '[data-pill-clear]', function () {
        const $pill = $(this).closest('.andreani-pill');
        $pill.find('[data-filter-check]').prop('checked', false);
        $pill.find('input[type="hidden"]').val('');
        cambio();
      });

      $(document).on('change', '[data-filter-check]', cambio);

      // Enter en un control del panel no tiene que enviar el form.
      $(document).on('keydown', '.andreani-pill input', (e) => {
        if (e.key === 'Enter') e.preventDefault();
      });
    },

    open($pill) {
      $pill.children('.andreani-filters-popover').prop('hidden', false).find('button, input').not(':disabled').first().trigger('focus');
      $pill.children('.andreani-filter-trigger').attr('aria-expanded', 'true');
      $pill.trigger('andreani:pill-open');
      this.place($pill);
    },

    place($pill) {
      const $panel = $pill.children('.andreani-filters-popover').css('left', '');
      if ($pill.css('position') === 'static') return;

      const overflow = $panel[0].getBoundingClientRect().right + 8 - document.documentElement.clientWidth;
      if (overflow > 0) $panel.css('left', -overflow);
    },

    abierta() {
      return $('.andreani-pill > .andreani-filters-popover:not([hidden])').length > 0;
    },

    close(devolverFoco) {
      $('.andreani-pill').each(function () {
        const $panel = $(this).children('.andreani-filters-popover');
        if ($panel.prop('hidden')) return;
        $panel.prop('hidden', true);
        const $boton = $(this).children('.andreani-filter-trigger').attr('aria-expanded', 'false');
        if (devolverFoco) $boton.trigger('focus');
      });
    },

    setCount($pill, cantidad) {
      $pill.find('.andreani-filter-trigger__count').text(cantidad).prop('hidden', cantidad === 0);
      $pill.children('.andreani-filter-trigger').toggleClass('is-active', cantidad > 0);
      $pill.find('[data-pill-clear]').prop('disabled', cantidad === 0);
    },

    renderApplied($contenedor, aplicados) {
      const $lista = $contenedor.children('.andreani-active-pills__list').empty();

      aplicados.forEach((pill) => {
        const $el = $(
          '<span class="andreani-active-pill">' +
            '<span class="andreani-active-pill__text"></span>' +
            '<button type="button" class="andreani-active-pill__remove">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
            '</button>' +
          '</span>'
        );
        $el.attr({ 'data-pill-type': pill.type, 'data-pill-group': pill.group, 'data-pill-key': pill.key });
        $el.find('.andreani-active-pill__remove').attr('aria-label', 'Quitar ' + pill.label);
        const $texto = $el.find('.andreani-active-pill__text').text(pill.label);
        if (pill.icon) $texto.prepend($('<img class="andr-service-icon" alt="" aria-hidden="true">').attr('src', pill.icon));
        $lista.append($el);
      });

      $contenedor.toggleClass('is-active', aplicados.length > 0);
    }
  };

  const AndreaniFilters = {
    init() {
      if (!$('.andreani-shipments-wrap .andreani-pill').length) return;

      AndreaniPills.init();
      AndreaniDateRange.init();
      $(document).on('andreani:pills-change', () => this.apply());
      $('#andreani-active-pills-clear').on('click', () => {
        AndreaniGrid.resetAll();
        this.render();
      });
      this.render();
    },

    apply() {
      const extraParams = AndreaniGrid.computeExtraParams();
      AndreaniTableLoader.loadTable(extraParams);
      this.render();
    },

    /**
     * Renderiza el contador en el trigger y los pills activos abajo.
     * Se llama desde AndreaniGrid.computeExtraParams cada vez que cambian filtros.
     */
    render() {
      const active = this.collectActive();

      $('.andreani-shipments-wrap .andreani-pill').each(function () {
        const $pill = $(this);
        AndreaniPills.setCount($pill, $pill.data('pill') === 'date'
          ? (active.some(p => p.group === 'date') ? 1 : 0)
          : $pill.find('[data-filter-check]:checked').length);
      });

      AndreaniPills.renderApplied($('#andreani-active-pills'), active);
    },

    collectActive() {
      const pills = [];

      $('[data-filter-check]:checked').each((_, el) => {
        const grupo = $(el).data('filter-check');
        const label = String($(el).data('label'));
        pills.push({ type: 'check-' + grupo, group: grupo, key: el.value, label: label });
      });

      const rango = AndreaniDateRange.$root ? AndreaniDateRange.label() : '';
      if (rango) pills.push({ type: 'date-range', group: 'date', key: 'custom', label: rango });

      return pills;
    },

    /**
     * Handler de los pills "✕". Lo expone como API porque se bindea en delegate.
     */
    removePill($pill) {
      const type = $pill.data('pill-type');
      const key  = $pill.data('pill-key');

      if (String(type).indexOf('check-') === 0) {
        $('[data-filter-check="' + String(type).slice(6) + '"]').filter(function () { return this.value === String(key); }).prop('checked', false);
      } else if (type === 'date-range') {
        $('input[name="andreani_date_from"]').val('');
        $('input[name="andreani_date_to"]').val('');
      }

      const extraParams = window.AndreaniGrid && AndreaniGrid.computeExtraParams
        ? AndreaniGrid.computeExtraParams()
        : {};

      if (window.AndreaniTableLoader && AndreaniTableLoader.loadTable) {
        AndreaniTableLoader.loadTable(extraParams);
      }

      this.render();
    }
  };

  /**
   * AndreaniBulkBar — barra flotante contextual que aparece cuando el
   * merchant selecciona filas con los checkboxes. Evalúa los `data-*` de
   * cada checkbox y renderiza solo las acciones que aplican al 100% de la
   * selección.
   *
   * Para registrar una acción nueva, sumar una entrada al array `ACTIONS`
   * con un `predicate(selection)` que retorne true si la acción aplica.
   * El `handler(ids, selection, $btn)` recibe los ids, la selección completa
   * (para inspeccionar `hasTracking` y demás) y el botón disparador.
   */
  const AndreaniBulkBar = {
    SELECTOR_ROW_CHECKBOX: 'input[name="order_ids[]"]',

    config: window.andreani_admin || {},

    ACTIONS: [],

    busy: false,

    init() {
      const $bar = $('#andreani-bulk-bar');
      if (!$bar.length) return;

      this.registerActions();
      this.bindCheckboxes();
      this.bindClose();
      $(window).on('resize', () => {
        if (!$bar.prop('hidden')) this.center();
      });
    },

    center() {
      const $bar = $('#andreani-bulk-bar');
      const card = document.querySelector('.andreani-page-card');
      if (!card || window.matchMedia('(max-width: 782px)').matches) {
        $bar.css('left', '');
        return;
      }
      const rect = card.getBoundingClientRect();
      $bar.css('left', rect.left + rect.width / 2);
    },

    t(key) {
      return this.config.i18n?.[key] || key;
    },

    /**
     * Tabla de acciones disponibles. Cada predicate recibe `selection`:
     * un array de objetos { id, status, hasTracking, shipped, hasError, clientType, paymentPending }.
     * El handler recibe (ids, selection, $btn).
     */
    registerActions() {
      const self = this;
      this.ACTIONS = [
        {
          key: 'pay',
          label: self.t('bulk_pay_label'),
          variant: 'ghost',
          predicate: (sel) => sel.length > 0 && sel.some(r => r.paymentPending),
          handler: () => window.open(self.config.pyme_historial_url, '_blank', 'noopener')
        },
        {
          // Mejora sobre la competencia: se habilita con cualquier selección y el
          // handler reporta los parciales (incluidas vs. omitidas sin tracking) en
          // vez de descartar en silencio las que aún no tienen seguimiento.
          key: 'download-labels',
          label: self.t('bulk_labels_label'),
          variant: 'primary',
          predicate: (sel) => sel.length > 0,
          handler: (ids, selection, $btn) => self.downloadLabels(selection, $btn)
        }
        // v1.6.0 podrá sumar: re-empaquetar (todos not_packaged + error).
      ];
    },

    /**
     * Descarga masiva de etiquetas. Separa las órdenes con tracking (incluidas) de
     * las que todavía no lo tienen (omitidas), respeta el tope del server y muestra
     * un notice con el resumen de parciales.
     */
    downloadLabels(selection, $btn) {
      if (this.busy) return;

      const withTracking = selection.filter(r => r.hasTracking).map(r => r.id);
      const skipped      = selection.filter(r => !r.hasTracking).length;

      if (!withTracking.length) {
        AndreaniShipments.showNotice($btn, this.t('bulk_labels_none'), 'warning');
        return;
      }

      const self = this;
      this.busy = true;
      $btn.prop('disabled', true);
      const release = AndreaniLoader.busy(this.t('bulk_labels_loading'));

      $.post(this.config.ajax_url || ajaxurl, {
        action: 'andreani_bulk_etiquetas',
        nonce: this.config.nonce_bulk_etiquetas,
        order_ids: withTracking
      })
        .done((res) => {
          if (res.success && res.data?.pdf) {
            AndreaniShipments.downloadFile(res.data.pdf, res.data.filename, 'pdf');
            self.notifySummary($btn, res.data.included, res.data.skipped + skipped);
          } else {
            AndreaniShipments.showNotice($btn, res.data?.message || self.t('bulk_labels_error'), 'error');
          }
        })
        .fail(() => {
          AndreaniShipments.showNotice($btn, self.t('network_error'), 'error');
        })
        .always(() => {
          self.busy = false;
          $btn.prop('disabled', false);
          release();
        });
    },

    notifySummary($btn, included, skipped) {
      let message = (included === 1)
        ? '1 etiqueta descargada.'
        : included + ' etiquetas descargadas.';

      if (skipped > 0) {
        message += (skipped === 1)
          ? ' 1 orden sin seguimiento todavía, no se incluyó.'
          : ' ' + skipped + ' órdenes sin seguimiento todavía, no se incluyeron.';
      }

      AndreaniShipments.showNotice($btn, message, skipped > 0 ? 'warning' : 'success');
    },

    bindCheckboxes() {
      const self = this;
      $(document).on('change', this.SELECTOR_ROW_CHECKBOX + ', .check-column input[type="checkbox"]', function() {
        self.update();
      });
      $(document).on('andreani:table-loaded', function() {
        self.update();
      });
    },

    bindClose() {
      const self = this;
      $('#andreani-bulk-bar-close').on('click', function() {
        $(self.SELECTOR_ROW_CHECKBOX + ':checked, .check-column input[type="checkbox"]:checked').prop('checked', false);
        self.update();
      });
    },

    selection() {
      return $(this.SELECTOR_ROW_CHECKBOX + ':checked').map(function() {
        const $cb = $(this);
        return {
          id: $cb.val(),
          status: $cb.data('status') || '',
          hasTracking: $cb.data('has-tracking') === 1 || $cb.data('has-tracking') === '1',
          shipped: $cb.data('shipped') === 1 || $cb.data('shipped') === '1',
          hasError: $cb.data('has-error') === 1 || $cb.data('has-error') === '1',
          clientType: $cb.data('client-type') || '',
          paymentPending: $cb.data('payment-pending') === 1 || $cb.data('payment-pending') === '1'
        };
      }).get();
    },

    update() {
      const selection = this.selection();
      const $bar = $('#andreani-bulk-bar');
      const $count = $('#andreani-bulk-bar-count');
      const $label = $('#andreani-bulk-bar-label');
      const $actions = $('#andreani-bulk-bar-actions');

      if (selection.length === 0) {
        $bar.prop('hidden', true);
        $('.andreani-page-card').removeClass('has-bulk-bar');
        $actions.empty();
        return;
      }

      $count.text(selection.length);
      $label.text($label.data(selection.length === 1 ? 'one' : 'many'));
      this.renderActions(selection);
      $bar.prop('hidden', false);
      $('.andreani-page-card').addClass('has-bulk-bar');
      this.center();
    },

    renderActions(selection) {
      const $actions = $('#andreani-bulk-bar-actions');
      $actions.empty();

      const ids = selection.map(r => r.id);

      this.ACTIONS.forEach((action) => {
        if (!action.predicate(selection)) return;

        const $btn = $('<button type="button" class="andr-btn andr-btn--sm"></button>')
          .addClass('andr-btn--' + (action.variant || 'primary'))
          .attr('data-bulk-action', action.key)
          .text(action.label)
          .on('click', () => action.handler(ids, selection, $btn));

        $actions.append($btn);
      });
    }
  };

  // Wrap computeExtraParams para disparar el render del popover/pills
  // sin tocar la lógica original (que es compartida con muchos lugares).
  const __originalComputeExtraParams = AndreaniGrid.computeExtraParams;
  AndreaniGrid.computeExtraParams = function() {
    const result = __originalComputeExtraParams.apply(this, arguments);
    if (window.AndreaniFilters && AndreaniFilters.render) {
      // Render asíncrono para que el DOM ya tenga las clases aplicadas
      // por el caller antes de leer el estado.
      setTimeout(() => AndreaniFilters.render(), 0);
    }
    return result;
  };

  // Delegate de "✕" en pills activos.
  $(document).on('click', '#andreani-active-pills-list .andreani-active-pill__remove', function() {
    if (window.AndreaniFilters) AndreaniFilters.removePill($(this).closest('.andreani-active-pill'));
  });

  /* ========================================
   * PRINT SETTINGS (AndreaniPrintSettings)
   * ======================================== */
  const AndreaniPrintSettings = {
    config: window.andreani_admin || {},
    loaded: false,
    loading: false,
    submitting: false,
    savedKey: null,
    pendingError: null,
    ERROR_STORAGE_KEY: 'andreaniPrintSettingsError',

    previewLabel(x, y, w, h) {
      const r = (n) => +n.toFixed(2);
      const pad = Math.min(w, h) * 0.09;
      const inner = w - pad * 2;
      const bars = Math.max(8, Math.round(inner / 4));
      const barW = inner / bars;
      const barH = h * 0.16;
      const barY = y + h - pad - barH;
      const headH = h * 0.12;
      const headX = x + pad;
      const headY = y + pad;
      const logoR = headH * 0.34;
      const logoCx = headX + headH * 0.72;
      const logoCy = headY + headH / 2;
      const strokeW = r(logoR * 0.26);

      let svg = `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="2" style="fill:var(--andr-color-surface);stroke:var(--andr-color-border)"/>`;
      svg += `<rect x="${r(headX)}" y="${r(headY)}" width="${r(inner)}" height="${r(headH)}" rx="1" style="fill:var(--andr-color-text-strong)"/>`;
      svg += `<g transform="rotate(-20 ${r(logoCx)} ${r(logoCy)})"><ellipse cx="${r(logoCx)}" cy="${r(logoCy)}" rx="${r(logoR)}" ry="${r(logoR * 0.6)}" stroke-width="${strokeW}" style="fill:none;stroke:var(--andr-color-surface)"/></g>`;
      svg += `<path d="M ${r(logoCx - logoR * 0.48)} ${r(logoCy + logoR * 0.5)} L ${r(logoCx)} ${r(logoCy - logoR * 0.5)} L ${r(logoCx + logoR * 0.48)} ${r(logoCy + logoR * 0.5)}" stroke-linejoin="round" stroke-width="${strokeW}" style="fill:none;stroke:var(--andr-color-surface)"/>`;
      [0.34, 0.46, 0.58].forEach((f, i) => {
        svg += `<rect x="${r(x + pad)}" y="${r(y + h * f)}" width="${r(inner * (0.9 - i * 0.22))}" height="${r(h * 0.035)}" rx="1" opacity="0.45" style="fill:var(--andr-color-text-subtle)"/>`;
      });
      for (let i = 0; i < bars; i++) {
        svg += `<rect x="${r(x + pad + i * barW)}" y="${r(barY)}" width="${r(barW * (i % 3 === 0 ? 0.7 : 0.34))}" height="${r(barH)}" style="fill:var(--andr-color-text-strong)"/>`;
      }
      return svg;
    },

    previewSvg(shape) {
      const zebra = shape === 'zebra';
      const paper = zebra ? { w: 150, h: 225 } : { w: 208, h: 294 };
      const vb = { w: 300, h: 320 };
      const ox = (vb.w - paper.w) / 2;
      const oy = (vb.h - paper.h) / 2;
      let labels = '';

      if (zebra) {
        const m = paper.w * 0.06;
        labels = this.previewLabel(ox + m, oy + m, paper.w - m * 2, paper.h - m * 2);
      } else {
        const m = paper.w * 0.1;
        const gap = paper.w * 0.06;
        const lw = (paper.w - m * 2 - gap) / 2;
        const lh = (paper.h - m * 2 - gap) / 2;
        if (shape === 'a4-4') {
          for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 2; col++) {
              labels += this.previewLabel(ox + m + col * (lw + gap), oy + m + row * (lh + gap), lw, lh);
            }
          }
        } else {
          labels = this.previewLabel(ox + (paper.w - lw) / 2, oy + (paper.h - lh) / 2, lw, lh);
        }
      }

      return `<svg viewBox="0 0 ${vb.w} ${vb.h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><rect x="${ox}" y="${oy}" width="${paper.w}" height="${paper.h}" rx="6" style="fill:var(--andr-color-surface);stroke:var(--andr-color-border)"/>${labels}</svg>`;
    },

    $root() {
      return $('[data-print-settings]');
    },

    $modal() {
      return $('#andreani-print-settings-modal');
    },

    noticeTarget() {
      const $body = this.$root().closest('.andr-modal__body');
      return $body.length ? $body : this.$root();
    },

    renderPreview() {
      const $root = this.$root();
      const $radio = $root.find('.andreani-print-option__radio:checked');
      $root.find('[data-print-preview]').html($radio.length ? this.previewSvg($radio.data('preview-shape')) : '');
      $root.find('[data-print-preview-caption]').text($radio.length ? $radio.data('preview-caption') : '');
    },

    init() {
      const $root = this.$root();
      if (!$root.length) return;

      const self = this;
      const $modal = this.$modal();

      $root.on('change', '.andreani-print-option__radio', function() {
        $('#andreani-print-settings-save').prop('disabled', !$(this).is(':checked'));
        self.renderPreview();
      });
      $('#andreani-print-settings-save').on('click', () => self.save());

      if ($modal.length) {
        $(document).on('click', '#andreani-print-settings-trigger', (e) => {
          e.preventDefault();
          self.open();
        });

        $modal.on('click', '.andr-modal__backdrop, .andreani-modal__backdrop, .andr-modal__close, .andreani-modal__close', () => self.close());

        $(document).on('keydown', (e) => {
          if (e.key === 'Escape' && $modal.is(':visible')) self.close();
        });
      } else {
        $(document).on('click', '.andr-tabs__item[data-tab="etiquetas"]', () => {
          if (!self.loaded && !self.loading) self.load();
        });

        try {
          self.pendingError = sessionStorage.getItem(self.ERROR_STORAGE_KEY);
          sessionStorage.removeItem(self.ERROR_STORAGE_KEY);
        } catch (err) {
          self.pendingError = null;
        }

        $root.closest('form').on('submit', function(e) {
          const key = $root.find('.andreani-print-option__radio:checked').val();
          if (self.submitting || !self.loaded || !key || key === self.savedKey) return;

          e.preventDefault();
          e.stopPropagation();
          self.saveBeforeSubmit(this, e.originalEvent && e.originalEvent.submitter, key);
        });
      }
    },

    open() {
      const $modal = this.$modal();
      $modal.show();
      if (AndreaniShipments.centerModal) AndreaniShipments.centerModal($modal);
      this.load();
    },

    close() {
      const $modal = this.$modal();
      if (!$modal.length) return;
      $modal.hide();
      $modal.find('.andr-modal__container').css({ left: '', top: '', transform: '', position: '' });
    },

    showLoader(isLoading, onHidden) {
      const $root = this.$root();
      const $box = $root.find('[data-print-loader]');

      if (isLoading) {
        $root.find('[data-print-options]').prop('hidden', true);
        AndreaniLoader.show($box, { size: 'lg', text: this.t('loader_print') });
      } else {
        AndreaniLoader.hide($box, onHidden);
      }
    },

    load() {
      const self = this;
      const $root = this.$root();

      this.loading = true;
      this.showLoader(true);
      $('#andreani-print-settings-save').prop('disabled', true);
      $root.find('.andreani-temp-notice').remove();

      $.post(this.config.ajax_url || ajaxurl, {
        action: 'andreani_get_print_settings',
        nonce: this.config.nonce_print_get
      })
        .done((res) => {
          if (res.success) {
            const key = parseInt(res.data?.key, 10) || 1;
            $root.find('.andreani-print-option__radio').prop('checked', false);
            $root.find(`.andreani-print-option__radio[value="${key}"]`).prop('checked', true);
            $('#andreani-print-settings-save').prop('disabled', false);
            self.renderPreview();
            self.showLoader(false, () => $root.find('[data-print-options]').prop('hidden', false));
            self.loaded = true;
            self.savedKey = String(key);
          } else {
            self.showLoadError(res.data?.message || self.t('print_load_error'));
          }
        })
        .fail(() => self.showLoadError(self.t('network_error')))
        .always(() => {
          self.loading = false;
          if (self.pendingError) {
            self.showBlockError(self.pendingError);
            self.pendingError = null;
          }
        });
    },

    persist(key) {
      const self = this;

      return $.post(this.config.ajax_url || ajaxurl, {
        action: 'andreani_save_print_settings',
        nonce: this.config.nonce_print_save,
        key: key
      }).then(
        (res) => (res.success ? res : $.Deferred().reject(res.data?.message || self.t('print_save_error'))),
        () => $.Deferred().reject(self.t('network_error'))
      );
    },

    showBlockError(message) {
      const $root = this.$root();
      $root.find('.andreani-temp-notice').remove();
      $root.prepend($('<div class="notice notice-error inline andreani-temp-notice" role="alert"></div>').append($('<p>').text(message)));
    },

    saveBeforeSubmit(form, submitter, key) {
      const self = this;
      const release = AndreaniLoader.busy(this.t('print_save_loading'));

      this.persist(key)
        .done(() => {
          self.savedKey = String(key);
          try { sessionStorage.removeItem(self.ERROR_STORAGE_KEY); } catch (err) { return; }
        })
        .fail((message) => {
          self.showBlockError(message);
          try { sessionStorage.setItem(self.ERROR_STORAGE_KEY, message); } catch (err) { return; }
        })
        .always(() => {
          release();
          self.submitting = true;
          if (form.requestSubmit) {
            form.requestSubmit(submitter || undefined);
          } else {
            form.submit();
          }
          self.submitting = false;
        });
    },

    showLoadError(message) {
      this.showLoader(false);
      this.$root().find('[data-print-options]').prop('hidden', true);
      AndreaniShipments.showNotice(this.noticeTarget(), message, 'error');
    },

    save() {
      const self = this;
      const key = this.$root().find('.andreani-print-option__radio:checked').val();
      if (!key) return;

      const $btn = $('#andreani-print-settings-save');
      $btn.prop('disabled', true);
      const release = AndreaniLoader.busy(this.t('print_save_loading'));

      this.persist(key)
        .done((res) => {
          self.savedKey = String(key);
          self.close();
          AndreaniShipments.showNotice($('.andreani-shipments-wrap, .andreani-settings-wrapper').first(), res.data?.message || self.t('print_save_success'), 'success');
        })
        .fail((message) => {
          AndreaniShipments.showNotice(self.noticeTarget(), message, 'error');
        })
        .always(() => {
          $btn.prop('disabled', false);
          release();
        });
    },

    t(key) {
      return this.config.i18n?.[key] || key;
    }
  };

  /* ========================================
   * PRODUCTS GRID (AndreaniProductsGrid)
   * ======================================== */
  const AndreaniProductsGrid = {
    config: window.andreani_admin || {},
    loaded: false,
    $container: null,
    isLoading: false,
    currentParams: { paged: 1, per_page: 10, s: '', service: [], mode: [] },
    analyzeRunning: false,
    analyzeInFlight: false,
    analyzeDrive: false,
    analyzeTimer: null,
    analyzeSamples: [],
    ANALYZE_POLL_MS: 5000,
    ANALYZE_SAMPLES: 8,

    init() {
      this.$container = $('#andreani-products-table-container');
      if (!this.$container.length || !$('.andreani-products-wrap').data('async-load')) return;
      this.config = window.andreani_admin || {};
      this.currentParams.per_page = parseInt(this.$container.data('per-page'), 10) || this.currentParams.per_page;
      AndreaniBoxPreview.mountThumbs($('.andreani-products-wrap .andreani-toolbar__filters').get(0));
      this.loadTable();
      this.bindEvents();
    },

    bindEvents() {
      const self = this;

      $(document).on('click', '#andreani-analyze-now', () => {
        self.analyzeDrive = true;
        self.startAnalyzeLoop();
      });

      $('#andreani-products-refresh').on('click', (e) => {
        e.preventDefault();
        if (!self.isLoading) self.loadTable();
      });

      $(document).on('submit', '#andreani-products-form', (e) => {
        e.preventDefault();
        if (!self.isLoading) self.loadTable({ paged: 1 });
      });

      AndreaniPills.init();
      $(document).on('andreani:pills-change', () => this.applyFilters());
      $('#andreani-products-pills-clear').on('click', () => self.loadTable({ paged: 1, service: [], mode: [], overflow: [], package: [] }));
      $('#andreani-products-missing-link').on('click', () => self.loadTable({ paged: 1, service: ['missing'], mode: [], overflow: [], package: [] }));

      $(document).on('click', '.andreani-product-select', (e) => e.stopPropagation());
      $(document).on('change', '.andreani-product-select', () => self.updateBulk());
      $(document).on('click', '[data-bulk-overflow]', function() {
        self.bulkOverflow($(this).attr('data-bulk-overflow'));
      });

      $(document).on('click', '#andreani-bulk-pkg-open', () => self.togglePackagePanel());
      $(document).on('click', '#andreani-bulk-pkg-cancel', () => self.togglePackagePanel(false));
      $(document).on('click', '#andreani-bulk-pkg-apply', () => self.bulkPackage(false));

      $(document).on('click', '#andreani-products-pills-list .andreani-active-pill__remove', function() {
        const $pill = $(this).closest('.andreani-active-pill');
        const group = $pill.attr('data-pill-group');
        self.loadTable({ paged: 1, [group]: (self.currentParams[group] || []).filter((v) => v !== $pill.attr('data-pill-key')) });
      });

      $(document).on('click', '.andreani-per-page__btn', function() {
        if (!$('.andreani-products-wrap').length) return;
        const val = parseInt($(this).data('per-page'), 10);
        $('.andreani-per-page__btn').removeClass('is-active').attr('aria-pressed', 'false');
        $(this).addClass('is-active').attr('aria-pressed', 'true');
        self.currentParams.per_page = val;
        self.loadTable({ paged: 1 });
      });

      $(document).on('click', '.andreani-products-wrap .andreani-page-btn', function() {
        if ($(this).attr('aria-disabled') === 'true') return;
        const p = parseInt($(this).attr('data-paged'), 10);
        if (p > 0) self.loadTable({ paged: p });
      });
    },

    loadTable(extra) {
      const self = this;
      if (self.isLoading) {
        self.pendiente = Object.assign(self.pendiente || {}, extra);
        return;
      }

      const editor = window.AndreaniProductEdit;
      if (editor && editor.$row) {
        editor.requestClose(() => self.loadTable(extra));
        return;
      }
      if (editor) editor.release();

      self.isLoading = true;

      const s = $('#andreani-products-search').val() || '';
      const $activePerPage = $('.andreani-per-page__btn.is-active');
      const perPage = $activePerPage.length
        ? parseInt($activePerPage.data('per-page'), 10)
        : (self.currentParams.per_page || 10);

      self.currentParams = Object.assign({}, self.currentParams, { s, per_page: perPage }, extra || {});
      self.renderFilters();

      self.showLoader();

      const params = Object.assign({}, self.currentParams, {
        action: 'andreani_products_table',
        nonce:  self.config.nonce_products_table,
      });

      $.post(self.config.ajax_url || ajaxurl, params)
        .done((res) => AndreaniLoader.hide(self.$container, () => {
          if (res.success) {
            self.loaded = true;
            self.$container.html(res.data.html);
            AndreaniBoxPreview.mountThumbs(self.$container.get(0));
            AndreaniBoxPreview.mountIcons(self.$container.get(0));
            AndreaniBoxPreview.mountArt(self.$container.get(0));
            AndreaniTestCart.paintRows();
            self.updateCounts(res.data.counts);
            self.updateAnalyzing(res.data.analyzing);
            self.updateBulk();
          } else {
            self.$container.html('<p class="andreani-products-empty">' + escapeHtml((self.config.i18n || {}).products_error || 'Error al cargar.') + '</p>');
          }
        }))
        .fail(() => AndreaniLoader.hide(self.$container, () => {
          self.$container.html('<p class="andreani-products-empty">' + escapeHtml((self.config.i18n || {}).products_error || 'Error al cargar.') + '</p>');
        }))
        .always(() => {
          self.isLoading = false;
          const pendiente = self.pendiente;
          self.pendiente = null;
          if (pendiente) self.loadTable(pendiente);
        });
    },

    updateBulk() {
      const count = $('.andreani-product-select:checked').length;
      $('#andreani-bulk').prop('hidden', count === 0);
      $('#andreani-bulk-count').text(count + (count === 1 ? ' seleccionado' : ' seleccionados'));
    },

    bulkOverflow(overflow) {
      const ids = $('.andreani-product-select:checked').map((i, el) => el.value).get();
      if (!ids.length) return;

      const $buttons = $('[data-bulk-overflow]').prop('disabled', true);
      $.post(this.config.ajax_url || ajaxurl, {
        action: 'andreani_bulk_overflow',
        nonce: this.config.nonce_save_dims,
        overflow,
        product_ids: ids,
      })
        .done((res) => {
          if (!res.success) return;
          this.flash(res.data.message);
          this.loadTable();
        })
        .always(() => $buttons.prop('disabled', false));
    },

    togglePackagePanel(open) {
      const $panel = $('#andreani-bulk-pkg-panel');
      const show = open === undefined ? $panel.prop('hidden') : open;
      const $msg = $('#andreani-bulk-pkg-msg').prop('hidden', true).text('');

      if (show) {
        const packages = AndreaniBoxPreview.packages();
        const group = (label, list) => (list.length
          ? '<optgroup label="' + escapeAttr(label) + '">' + list.map((p) => '<option value="' + escapeAttr(p.id) + '">' + escapeHtml(p.name + ' · ' + window.AndreaniPackagePicker.dimsText(p)) + '</option>').join('') + '</optgroup>'
          : '');
        $('#andreani-bulk-pkg-select').html(
          group($panel.attr('data-boxes-label'), packages.filter((p) => p.type !== 'juego')) + group($panel.attr('data-sets-label'), packages.filter((p) => p.type === 'juego'))
        );
        if (!packages.length) $msg.text($panel.attr('data-none')).prop('hidden', false);
        $('#andreani-bulk-pkg-apply').prop('disabled', !packages.length);
      }

      $panel.prop('hidden', !show);
      $('#andreani-bulk-pkg-open').attr('aria-expanded', show ? 'true' : 'false');
    },

    bulkPackage(convert) {
      const ids = $('.andreani-product-select:checked').map((i, el) => el.value).get();
      const packageId = $('#andreani-bulk-pkg-select').val();
      if (!ids.length || !packageId) return;

      const $apply = $('#andreani-bulk-pkg-apply').prop('disabled', true);
      const $msg = $('#andreani-bulk-pkg-msg').prop('hidden', true).text('');
      const done = () => this.togglePackagePanel(false);

      $.post(this.config.ajax_url || ajaxurl, {
        action: 'andreani_bulk_package',
        nonce: this.config.nonce_save_dims,
        package_id: packageId,
        product_ids: ids,
        convert: convert ? 1 : 0,
      })
        .done((res) => {
          if (!res.success) {
            $msg.text((res.data && res.data.message) || '').prop('hidden', false);
            return;
          }

          if (res.data.needs_confirm) {
            $msg.text($('#andreani-bulk-pkg-panel').attr('data-confirm').replace('%d', res.data.to_convert) + ' ')
              .append($('<button type="button" class="andr-pem__hint-action"></button>').text($apply.text()).on('click', () => this.bulkPackage(true)))
              .prop('hidden', false);
            return;
          }

          done();
          this.flash(res.data.message, res.data.warnings);
          this.loadTable();
        })
        .fail((xhr) => {
          $msg.text((xhr.responseJSON && xhr.responseJSON.data && xhr.responseJSON.data.message) || '').prop('hidden', false);
        })
        .always(() => $apply.prop('disabled', false));
    },

    updateCounts(counts) {
      Object.keys(counts || {}).forEach((key) => {
        $('[data-count="' + key + '"]').text(Number(counts[key]).toLocaleString('es-AR'));
      });
      $('#andreani-products-missing').prop('hidden', !(counts.missing > 0));
    },

    applyFilters() {
      const next = { paged: 1, service: [], mode: [], overflow: [], package: [] };
      $('.andreani-products-wrap [data-filter-check]:checked').each(function () {
        next[$(this).attr('data-filter-check')].push(this.value);
      });
      this.loadTable(next);
    },

    renderFilters() {
      const params = this.currentParams;
      const aplicados = [];

      $('.andreani-products-wrap [data-filter-check]').each(function () {
        const group = $(this).attr('data-filter-check');
        const on = (params[group] || []).indexOf(this.value) !== -1;
        this.checked = on;
        if (on) {
          aplicados.push({ type: 'check', group, key: this.value, label: $(this).attr('data-label'), icon: $(this).closest('label').find('.andr-service-icon').attr('src') });
        }
      });

      $('.andreani-products-wrap .andreani-pill').each(function () {
        AndreaniPills.setCount($(this), $(this).find('[data-filter-check]:checked').length);
      });
      AndreaniPills.renderApplied($('#andreani-products-pills'), aplicados);
    },

    flash(message, warnings) {
      $('.andreani-products-flash').remove();
      const $msg = $('<p class="andreani-products-flash andreani-products-inline-msg andreani-products-inline-msg--success" role="status"></p>').text(message);
      this.$container.before($msg);
      setTimeout(() => $msg.remove(), 3500);

      if (warnings && warnings.length) {
        const $warn = $('<p class="andreani-products-flash andreani-products-inline-msg andreani-products-inline-msg--warning" role="status"></p>').text(warnings.join(' '));
        this.$container.before($warn);
        setTimeout(() => $warn.remove(), 15000);
      }
    },

    updateAnalyzing(progress) {
      $('#andreani-products-analyzing').prop('hidden', !progress);

      if (!progress) {
        this.stopAnalyzeLoop();
        return;
      }

      if (progress.stalled) this.analyzeDrive = true;
      this.renderAnalyzing(progress);
      this.startAnalyzeLoop();
    },

    renderAnalyzing(progress) {
      const $notice = $('#andreani-products-analyzing');
      const total = Number(progress.total) || 0;
      const done = Math.min(Number(progress.done) || 0, total);
      const pct = total > 0 ? Math.floor(done * 100 / total) : 0;

      $notice.find('[data-analyzing="done"]').text(done.toLocaleString('es-AR'));
      $notice.find('[data-analyzing="total"]').text(total.toLocaleString('es-AR'));
      $notice.find('[data-analyzing="percent"]').text(pct + '%');
      $notice.find('[data-analyzing="bar"]').attr('value', pct);
      $notice.find('[data-analyzing="hint"]').prop('hidden', !this.analyzeDrive);
      $('#andreani-analyze-now').prop('disabled', this.analyzeDrive);

      const eta = this.estimateRemaining(done, total);
      $notice.find('[data-analyzing="eta"]').text(eta).prop('hidden', !eta);
    },

    estimateRemaining(done, total) {
      const samples = this.analyzeSamples;
      const last = samples[samples.length - 1];

      if (last && done < last.done) samples.length = 0;
      if (!last || done !== last.done) samples.push({ t: Date.now(), done });
      if (samples.length > this.ANALYZE_SAMPLES) samples.shift();

      if (samples.length < 2) return '';

      const first = samples[0];
      const latest = samples[samples.length - 1];
      const seconds = (latest.t - first.t) / 1000;
      const gained = latest.done - first.done;
      if (seconds <= 0 || gained <= 0) return '';

      const minutes = Math.ceil(((total - done) / (gained / seconds)) / 60);
      const i18n = this.config.i18n || {};

      if (minutes <= 1) return i18n.analyze_eta_soon || '';
      if (minutes >= 90) return (i18n.analyze_eta_hours || '').replace('%d', Math.round(minutes / 60));
      return (i18n.analyze_eta_minutes || '').replace('%d', minutes);
    },

    startAnalyzeLoop() {
      if (this.analyzeRunning) {
        if (this.analyzeDrive && !this.analyzeInFlight) {
          clearTimeout(this.analyzeTimer);
          this.analyzeStep();
        }
        return;
      }

      this.analyzeRunning = true;
      this.analyzeSamples = [];
      this.analyzeStep();
    },

    stopAnalyzeLoop() {
      clearTimeout(this.analyzeTimer);
      this.analyzeRunning = false;
      this.analyzeInFlight = false;
      this.analyzeDrive = false;
      this.analyzeSamples = [];
    },

    analyzeStep() {
      const self = this;
      self.analyzeInFlight = true;

      $.post(self.config.ajax_url || ajaxurl, {
        action: 'andreani_classify_step',
        nonce: self.config.nonce_products_table,
        force: self.analyzeDrive ? 1 : 0,
      })
        .done((res) => {
          self.analyzeInFlight = false;
          if (!res.success) {
            self.stopAnalyzeLoop();
            return;
          }

          const data = res.data;
          if (data.finished) {
            self.stopAnalyzeLoop();
            $('#andreani-products-analyzing').prop('hidden', true);
            const reload = () => (self.isLoading ? setTimeout(reload, 500) : self.loadTable());
            reload();
            return;
          }

          if (data.stalled) self.analyzeDrive = true;
          self.renderAnalyzing(data);
          self.analyzeNext(data.processed > 0 ? 0 : self.ANALYZE_POLL_MS);
        })
        .fail(() => {
          self.analyzeInFlight = false;
          self.analyzeNext(self.ANALYZE_POLL_MS * 2);
        });
    },

    analyzeNext(delay) {
      clearTimeout(this.analyzeTimer);
      this.analyzeTimer = setTimeout(() => this.analyzeStep(), delay);
    },

    showLoader() {
      const i18n = this.config.i18n || {};

      AndreaniLoader.show(this.$container, this.loaded
        ? { size: 'lg', text: i18n.loader_products_update }
        : { size: 'lg', phrases: i18n.loader_products_phrases });
    },
  };

  /* ========================================
   * PRODUCT EDITOR (AndreaniProductEdit)
   * ======================================== */
  const AndreaniProductEdit = {
    config: window.andreani_admin || {},
    $panel: null,
    $holder: null,
    $row: null,
    preview: null,
    baseline: '',
    pending: null,

    wooSku: '',

    MODE_SINGLE: 'single',
    MODE_APILADO: 'apilado',
    MODE_MULTIBULTO: 'multibulto',

    init() {
      this.$panel = $('#andreani-product-editor');
      if (!this.$panel.length) return;
      this.$holder = $('#andreani-product-editor-holder');
      this.config = window.andreani_admin || {};
      AndreaniBoxPreview.configure($.extend({}, this.config.box_preview, { i18n: this.strings() }));
      this.preview = AndreaniBoxPreview.createPreview({
        root: this.$panel.find('.andr-dispatch__preview').get(0),
        ajaxUrl: this.config.ajax_url || ajaxurl,
        nonce: this.config.nonce_preview_bultos,
        getDraft: () => this.previewPayload(),
        hint: () => (this.currentMode() === this.MODE_MULTIBULTO && this.packageMode() !== 'juego' ? AndreaniBoxPreview.ignoredHint(this.collectBultos()) : ''),
        blocked: () => (this.currentMode() === this.MODE_APILADO && !this.collectApilado() ? (this.strings().stack_incomplete || '') : (this.currentMode() === this.MODE_MULTIBULTO && this.packageMode() !== 'juego' ? AndreaniBoxPreview.incompleteText(this.collectBultos()) : '')),
        onRead: (found) => this.flow.info(found),
        quantity: () => (this.flow ? this.flow.quantity() : 1),
      });
      this.flow = AndreaniBoxPreview.createFlow({
        root: this.$panel.get(0),
        units: this.config.units || { weight: 'kg', dimension: 'cm' },
        onStep: () => {
          if (this.$row) this.preview.refresh();
        },
        onCancel: () => {
          this.open(this.$row);
          this.flow.read();
        },
      });
      this.picker = window.AndreaniPackagePicker.create({
        root: this.$panel.find('[data-andr="package"]'),
        scope: this.$panel,
        getMode: () => this.currentMode(),
        getManual: () => this.manualPackage(),
        getSize: () => ({ length: parseFloat($('#andreani-edit-length').val()), width: parseFloat($('#andreani-edit-width').val()), height: parseFloat($('#andreani-edit-height').val()) }),
        onChange: () => {
          if (this.currentMode() === this.MODE_MULTIBULTO && !this.packageMode() && !$('#andreani-bultos-cards .andreani-bulto-card').length) this.addCard();
          this.afterChange();
        },
      });
      this.bindEvents();
      this.$panel.on('input change', '#andreani-edit-units, input[name="andreani_edit_overflow"]', () => this.afterChange());
      this.$panel.on('input change', '#andreani-edit-length, #andreani-edit-width, #andreani-edit-height', () => this.picker.checkFit());
    },

    packageMode() {
      const pkg = this.picker && this.picker.effective();
      if (!pkg) return '';
      return pkg.type === 'juego' ? 'juego' : 'caja';
    },

    manualPackage() {
      const value = (id) => parseFloat($(id).val()) || 0;
      const own = { length: value('#andreani-edit-length'), width: value('#andreani-edit-width'), height: value('#andreani-edit-height'), weight: value('#andreani-edit-weight') };

      if (this.currentMode() !== this.MODE_MULTIBULTO) {
        return own.length > 0 && own.width > 0 && own.height > 0 ? { type: 'caja', length: own.length, width: own.width, height: own.height } : null;
      }

      const boxes = [Object.assign({ ref: String($('#andreani-edit-main-ref').val() ?? '').trim() }, own)].concat(this.collectBultos().map((b) => ({ ref: b.name, length: b.depth, width: b.width, height: b.height, weight: b.weight })));
      const complete = boxes.every((b) => b.length > 0 && b.width > 0 && b.height > 0 && b.weight > 0);

      return complete && boxes.length >= 2 ? { type: 'juego', boxes } : null;
    },

    effectiveInputs() {
      const pkg = this.picker && this.picker.effective();
      const value = (id) => parseFloat($(id).val()) || 0;

      if (pkg && pkg.type === 'juego') {
        const first = pkg.boxes[0];
        return {
          weight: first.weight, length: first.length, width: first.width, height: first.height,
          bultos: pkg.boxes.slice(1).map((b) => ({ name: b.ref, height: b.height, width: b.width, depth: b.length, weight: b.weight })),
        };
      }

      if (pkg) {
        return { weight: value('#andreani-edit-weight'), length: pkg.length, width: pkg.width, height: pkg.height, bultos: [] };
      }

      return { weight: value('#andreani-edit-weight'), length: value('#andreani-edit-length'), width: value('#andreani-edit-width'), height: value('#andreani-edit-height'), bultos: this.collectBultos() };
    },

    strings() {
      return (this.config.i18n || {}).dispatch || {};
    },

    bindEvents() {
      const self = this;
      const ROW = '.andreani-products-wrap .andreani-product-item[data-product-id]';

      $(document).on('click', ROW, function() {
        self.toggle($(this));
      });

      $(document).on('keydown', ROW, function(e) {
        if (e.target !== this) return;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          self.toggle($(this));
        }
      });

      $('#andreani-edit-discard').on('click', () => {
        const then = self.pending;
        self.pending = null;
        $('#andreani-edit-confirm').prop('hidden', true);
        self.close();
        if (then) then();
      });

      $('#andreani-edit-keep').on('click', () => {
        self.pending = null;
        $('#andreani-edit-confirm').prop('hidden', true);
      });

      $('#andreani-bultos-add').on('click', () => {
        self.addCard();
        self.afterChange();
        const grid = $('#andreani-bultos-cards').closest('.andr-boxes__grid').get(0);
        const first = $('#andreani-bultos-cards .andreani-bulto-card').last().find('input').get(0);
        grid.scrollTop = grid.scrollHeight;
        if (first) first.focus({ preventScroll: true });
      });
      this.$panel.on('click', '.andreani-bulto-card__remove', function() {
        $(this).closest('.andreani-bulto-card').remove();
        self.afterChange();
      });

      this.$panel.on('click', '.andreani-bulto-card__switch', () => {
        $('#andreani-bultos-cards').empty();
        self.setMode(self.MODE_APILADO);
      });

      this.$panel.on('input',
        '#andreani-edit-weight, #andreani-edit-length, #andreani-edit-width, #andreani-edit-height, .andreani-bulto-card input',
        function() {
          $('#andreani-edit-bultos-invalid').hide();
          $(this).closest('.andreani-bulto-card').find('.andreani-bulto-card__incomplete').hide();
          self.markSameDims();
          self.picker.refresh();
          self.recalcStatus();
        });

      this.$panel.on('change', '[data-andr="mode-input"]', function() {
        self.setMode($(this).val());
      });

      this.$panel.on('input', '#andreani-edit-apilado-fields input', () => {
        $('#andreani-edit-apilado-invalid').toggle(self.currentMode() === self.MODE_APILADO && !self.collectApilado());
        self.recalcStatus();
      });

      this.$panel.on('input', '#andreani-edit-sku', () => this.refreshSkuHint());
      this.$panel.on('click', '.andr-pem__hint-action', () => {
        $('#andreani-edit-sku').val(this.wooSku);
        this.refreshSkuHint();
      });

      $('#andreani-product-edit-save').on('click', () => this.save());
      $('#andreani-edit-discard-go').on('click', () => this.save(true));
      $('#andreani-edit-discard-cancel').on('click', () => $('#andreani-edit-confirm-discard').prop('hidden', true));
    },

    numAttr($row, key) {
      return parseFloat($row.attr('data-' + key)) || '';
    },

    snapshot() {
      return JSON.stringify([
        this.currentMode(),
        this.overflowValue(),
        this.picker ? this.picker.value() : '',
        this.$panel.find('input[type="number"], input[type="text"]').map((i, el) => el.value).get(),
      ]);
    },

    isDirty() {
      return !!this.$row && this.snapshot() !== this.baseline;
    },

    toggle($row) {
      if (this.$row && this.$row[0] === $row[0]) {
        this.requestClose();
        return;
      }
      this.requestClose(() => this.open($row));
    },

    requestClose(then) {
      if (!this.$row) {
        if (then) then();
        return;
      }

      if (this.isDirty()) {
        this.pending = then || null;
        const $confirm = $('#andreani-edit-confirm').prop('hidden', false);
        $confirm.get(0).scrollIntoView({ block: 'nearest' });
        return;
      }

      this.close();
      if (then) then();
    },

    open($row) {
      const $content = $row.closest('.andreani-product-entry').find('.andreani-product-detail__content');
      const parse = (key, fallback) => {
        try {
          const value = JSON.parse($row.attr(key) || '');
          return value && typeof value === 'object' ? value : fallback;
        } catch (e) {
          return fallback;
        }
      };

      this.$panel.appendTo($content);
      this.$row = $row;

      $('#andreani-edit-product-id').val($row.attr('data-product-id'));
      const editUrl = $row.attr('data-edit-url') || '';
      $('#andreani-edit-product-link').attr('href', editUrl || '#').prop('hidden', !editUrl);
      this.wooSku = $row.attr('data-woo-sku') || '';
      $('#andreani-edit-sku').val($row.attr('data-sku') || '');
      this.refreshSkuHint();
      $('#andreani-edit-main-ref').val($row.attr('data-main-ref') || '');
      $('#andreani-edit-units').val(parseInt($row.attr('data-units-per-box'), 10) || 1);
      $('#andreani-edit-overflow').val($row.attr('data-overflow') || 'inherit');
      $('#andreani-edit-weight').val(this.numAttr($row, 'weight'));
      $('#andreani-edit-length').val(this.numAttr($row, 'length'));
      $('#andreani-edit-width').val(this.numAttr($row, 'width'));
      $('#andreani-edit-height').val(this.numAttr($row, 'height'));
      $('#andreani-edit-message').hide().text('').removeClass('andreani-products-inline-msg--success andreani-products-inline-msg--error');
      $('#andreani-edit-confirm').prop('hidden', true);
      $('#andreani-edit-apilado-invalid, #andreani-edit-bultos-invalid').hide();

      $('#andreani-edit-confirm-discard').prop('hidden', true);

      let bultos = parse('data-bultos-json', []);
      if (!Array.isArray(bultos)) bultos = [];
      this.renderCards(bultos);

      let apilado = parse('data-apilado-json', {});
      if (Array.isArray(apilado)) apilado = {};
      this.renderApilado(apilado);
      this.$panel.find('[data-andr="capacity"]').removeAttr('data-last-mode');

      let mode = this.MODE_SINGLE;
      if (bultos.length || $row.attr('data-mode') === this.MODE_MULTIBULTO) mode = this.MODE_MULTIBULTO;
      else if (this.isValidApilado(apilado)) mode = this.MODE_APILADO;
      this.setMode(mode);
      this.picker.set($row.attr('data-box-ref') || '');
      this.afterChange();

      this.baseline = this.snapshot();

      $row.attr('aria-expanded', 'true').closest('.andreani-product-entry').addClass('is-open');

      this.flow.read();
      if ($row.attr('data-missing') === '1') {
        this.flow.edit(2, false);
        this.$panel.find('.andreani-product-dims input').filter(function() { return !parseFloat($(this).val()); }).first().trigger('focus');
      }
    },

    release() {
      this.pending = null;
      if (this.$row) {
        this.$row.attr('aria-expanded', 'false');
        this.$row = null;
      }
      if (this.$panel && this.$holder) this.$panel.appendTo(this.$holder);
    },

    close($replacement) {
      const $row = this.$row;
      if (!$row) return;

      const $entry = $row.closest('.andreani-product-entry');
      const hadFocus = this.$panel.get(0).contains(document.activeElement);
      this.$row = null;
      this.pending = null;
      $entry.removeClass('is-open');

      if ($replacement) {
        $row.replaceWith($replacement);
      } else {
        $row.attr('aria-expanded', 'false');
      }

      if (hadFocus) ($replacement || $row).get(0).focus({ preventScroll: true });

      setTimeout(() => {
        if (!this.$row) this.$panel.appendTo(this.$holder);
      }, 350);
    },

    refreshSkuHint() {
      const $hint = $('#andreani-edit-sku-hint').removeClass('andr-pem__hint--error');
      const value = String($('#andreani-edit-sku').val() ?? '').trim();
      const text = (key) => $hint.attr('data-' + key);
      $('#andreani-edit-sku').attr('title', text('default'));

      if (this.wooSku && (value === this.wooSku || !value)) {
        $hint.text(text('woo'));
      } else if (this.wooSku) {
        $hint.text(text('own') + ' · ').append($('<button type="button" class="andr-pem__hint-action"></button>').text(text('use-woo')));
      } else {
        $hint.text('');
      }
    },

    currentMode() {
      const mode = this.$panel.find('[data-andr="mode-input"]').val();
      return (mode === this.MODE_APILADO || mode === this.MODE_MULTIBULTO) ? mode : this.MODE_SINGLE;
    },

    setMode(mode) {
      mode = (mode === this.MODE_APILADO || mode === this.MODE_MULTIBULTO) ? mode : this.MODE_SINGLE;

      $('#andreani-edit-confirm-discard').prop('hidden', true);

      this.$panel.find('[data-andr="mode-input"]').val(mode);

      if (mode === this.MODE_MULTIBULTO && !$('#andreani-bultos-cards .andreani-bulto-card').length && !this.packageMode()) {
        this.addCard();
      }

      $('#andreani-edit-panel-multibulto').prop('hidden', mode !== this.MODE_MULTIBULTO);
      $('#andreani-edit-apilado-invalid').hide();
      $('#andreani-edit-bultos-invalid').hide();

      this.picker.refresh();
      this.afterChange();
    },

    cardHtml(index, b) {
      b = b || {};
      const v = (x) => (x === undefined || x === null) ? '' : x;
      const ownName = b.name && b.name !== 'Bulto ' + (index + 2) ? b.name : '';
      const u = this.config.units || { weight: 'kg', dimension: 'cm' };
      const s = this.strings();
      const field = (key, label, unit, cls, step, value) => AndreaniBoxPreview.dimField({ key, label, unit, cls, step, value: v(value) });
      return ''
        + '<div class="andreani-bulto-card andr-box">'
        +   '<span class="andr-box__title andreani-bulto-card__title">' + escapeHtml(s.piece_title) + ' ' + (index + 2) + '</span>'
        +   '<label class="andr-box__ref"><span class="screen-reader-text">' + escapeHtml(s.piece_reference) + '</span>'
        +     '<input type="text" class="b-name" maxlength="120" placeholder="' + escapeAttr(s.piece_reference_hint) + '" value="' + escapeAttr(ownName) + '"></label>'
        +   '<div class="andr-box__dims">'
        +     field('length', s.label_length, u.dimension, 'b-depth', '0.01', b.depth)
        +     field('width', s.label_width, u.dimension, 'b-width', '0.01', b.width)
        +     field('height', s.label_height, u.dimension, 'b-height', '0.01', b.height)
        +     field('weight', s.label_weight, u.weight, 'b-weight', '0.001', b.weight)
        +   '</div>'
        +   '<button type="button" class="andr-btn andr-btn--ghost andr-btn--sm andreani-bulto-card__remove" aria-label="' + escapeAttr(s.piece_remove) + '" title="' + escapeAttr(s.piece_remove) + '">&times;</button>'
        +   '<div class="andreani-bulto-card__warning andr-dispatch__warnbox" style="display:none;">'
        +     '<span>' + escapeHtml(s.same_dims_warning || '') + '</span>'
        +     '<button type="button" class="andr-btn andr-btn--secondary andr-btn--sm andreani-bulto-card__switch">' + escapeHtml(s.switch_to_apilado || '') + '</button>'
        +   '</div>'
        +   '<p class="andreani-bulto-card__incomplete andr-dispatch__warnbox" style="display:none;">' + escapeHtml(s.piece_incomplete || '') + '</p>'
        + '</div>';
    },

    renderCards(bultos) {
      const $cards = $('#andreani-bultos-cards');
      $cards.empty();
      (bultos || []).forEach((b, i) => $cards.append(this.cardHtml(i, b)));
      this.afterChange();
    },

    addCard(b) {
      const $cards = $('#andreani-bultos-cards');
      const i = $cards.find('.andreani-bulto-card').length;
      $cards.append(this.cardHtml(i, b));
    },

    afterChange() {
      const title = this.strings().piece_title;
      $('#andreani-edit-box-title').text(this.currentMode() === this.MODE_MULTIBULTO ? title + ' 1' : this.strings().box_single);
      const $measures = $('#andreani-edit-measures-label');
      $measures.text($measures.attr('data-wc')).prop('hidden', this.packageMode() === 'caja');
      $('#andreani-bultos-cards .andreani-bulto-card').each(function(i) {
        $(this).find('.andreani-bulto-card__title').text(title + ' ' + (i + 2));
      });
      this.markSameDims();
      this.recalcStatus();
    },

    round2(value) {
      return Math.round((parseFloat(value) || 0) * 100) / 100;
    },

    sortedDims(a, b, c) {
      return [this.round2(a), this.round2(b), this.round2(c)].sort((x, y) => x - y).join('|');
    },

    partialCards() {
      return $('#andreani-bultos-cards .andreani-bulto-card').filter(function() {
        const filled = ['.b-height', '.b-width', '.b-depth', '.b-weight']
          .filter((sel) => (parseFloat($(this).find(sel).val()) || 0) > 0).length;
        return filled > 0 && filled < 4;
      });
    },

    markSameDims() {
      if (this.packageMode()) {
        $('#andreani-bultos-cards .andreani-bulto-card__warning').hide();
        return;
      }

      const width = this.round2($('#andreani-edit-width').val());
      const height = this.round2($('#andreani-edit-height').val());
      const depth = this.round2($('#andreani-edit-length').val());
      const hasPrincipal = width > 0 && height > 0 && depth > 0;
      const self = this;

      $('#andreani-bultos-cards .andreani-bulto-card').each(function() {
        const $c = $(this);
        const same = hasPrincipal
          && self.sortedDims($c.find('.b-height').val(), $c.find('.b-width').val(), $c.find('.b-depth').val())
            === self.sortedDims(height, width, depth);
        $c.find('.andreani-bulto-card__warning').toggle(!!same);
      });
    },

    collectBultos() {
      const bultos = [];
      $('#andreani-bultos-cards .andreani-bulto-card').each(function() {
        const $c = $(this);
        bultos.push({
          name:   ($c.find('.b-name').val() || '').trim(),
          height: parseFloat($c.find('.b-height').val()) || 0,
          width:  parseFloat($c.find('.b-width').val())  || 0,
          depth:  parseFloat($c.find('.b-depth').val())  || 0,
          weight: parseFloat($c.find('.b-weight').val()) || 0,
        });
      });
      return bultos;
    },

    hasCompleteBulto() {
      return this.collectBultos().some((b) => b.weight > 0 && b.height > 0 && b.width > 0 && b.depth > 0);
    },

    draftPayload() {
      const mode = this.currentMode();
      const apilado = this.collectApilado();
      return {
        weight:        $('#andreani-edit-weight').val(),
        length:        $('#andreani-edit-length').val(),
        width:         $('#andreani-edit-width').val(),
        height:        $('#andreani-edit-height').val(),
        dispatch_mode: mode,
        box_ref:       this.picker ? this.picker.value() : '',
        bultos_json:   JSON.stringify(mode === this.MODE_MULTIBULTO && this.packageMode() !== 'juego' ? this.collectBultos() : []),
        main_ref:      mode === this.MODE_MULTIBULTO && this.packageMode() !== 'juego' ? String($('#andreani-edit-main-ref').val() ?? '').trim() : '',
        units_per_box: mode === this.MODE_SINGLE ? $('#andreani-edit-units').val() : 1,
        overflow:      this.overflowValue(),
        apilado_json:  JSON.stringify(mode === this.MODE_APILADO ? (apilado || {}) : {}),
      };
    },

    unitsValue() {
      return parseInt($('#andreani-edit-units').val(), 10) || 1;
    },

    overflowValue() {
      return $('#andreani-edit-overflow').val() || 'inherit';
    },

    previewPayload() {
      const draft = this.draftPayload();
      draft.product_id = $('#andreani-edit-product-id').val();
      if (this.currentMode() === this.MODE_MULTIBULTO && this.packageMode() !== 'juego') {
        draft.bultos_json = JSON.stringify(AndreaniBoxPreview.completeBultos(this.collectBultos()));
      }
      return draft;
    },

    serverError(xhr) {
      return (xhr && xhr.responseJSON && xhr.responseJSON.data) || {};
    },

    renderApilado(apilado) {
      const valid = this.isValidApilado(apilado);
      $('#andreani-edit-apilado-max-units').val(valid ? apilado.maxStackableUnits : '');
      $('#andreani-edit-apilado-inc-height').val(valid ? apilado.unitIncrementHeight : '');
      $('#andreani-edit-apilado-inc-width').val(valid ? apilado.unitIncrementWidth : '');
      $('#andreani-edit-apilado-inc-depth').val(valid ? apilado.unitIncrementDepth : '');
    },

    isValidApilado(a) {
      if (!a) return false;
      const maxUnits = parseInt(a.maxStackableUnits, 10) || 0;
      const incH = parseFloat(a.unitIncrementHeight) || 0;
      const incW = parseFloat(a.unitIncrementWidth) || 0;
      const incD = parseFloat(a.unitIncrementDepth) || 0;
      if (incH < 0 || incW < 0 || incD < 0) return false;
      return maxUnits >= 2 && (incH > 0 || incW > 0 || incD > 0);
    },

    collectApilado() {
      const a = {
        maxStackableUnits:   parseInt($('#andreani-edit-apilado-max-units').val(), 10) || 0,
        unitIncrementHeight: parseFloat($('#andreani-edit-apilado-inc-height').val()) || 0,
        unitIncrementWidth:  parseFloat($('#andreani-edit-apilado-inc-width').val()) || 0,
        unitIncrementDepth:  parseFloat($('#andreani-edit-apilado-inc-depth').val()) || 0,
      };
      return this.isValidApilado(a) ? a : null;
    },

    describe() {
      const mode = this.currentMode();
      const eff = this.effectiveInputs();
      const pkg = this.picker && this.picker.effective();
      const apilado = this.collectApilado();
      const boxes = [{ length: eff.length, width: eff.width, height: eff.height, weight: eff.weight }];

      this.flow.render({
        mode,
        missing: !(eff.weight > 0 && eff.length > 0 && eff.width > 0 && eff.height > 0),
        units: mode === this.MODE_APILADO ? (apilado ? apilado.maxStackableUnits : 0) : this.unitsValue(),
        packageName: pkg && pkg.name ? pkg.name : '',
        boxes: mode === this.MODE_MULTIBULTO ? boxes.concat(eff.bultos.map((b) => ({ length: b.depth, width: b.width, height: b.height, weight: b.weight }))) : boxes,
      });
    },

    recalcStatus() {
      const mode = this.currentMode();

      AndreaniBoxPreview.syncCapacity(this.$panel, { mode, overflow: this.overflowValue() });
      this.describe();

      this.preview.refresh();
    },

    discardedConfig() {
      const mode = this.currentMode();
      const apilado = mode !== this.MODE_APILADO && !!this.collectApilado();
      const bultos = mode !== this.MODE_MULTIBULTO && this.collectBultos().some((b) => b.weight > 0 || b.height > 0 || b.width > 0 || b.depth > 0);
      if (apilado && bultos) return 'both';
      if (apilado) return 'apilado';
      return bultos ? 'bultos' : '';
    },

    save(confirmed) {
      const self = this;
      const $btn = $('#andreani-product-edit-save');
      const $msg = $('#andreani-edit-message');
      const i18n = (this.config.i18n || {});
      const mode = this.currentMode();
      const apilado = this.collectApilado();

      $msg.hide().text('').removeClass('andreani-products-inline-msg--success andreani-products-inline-msg--error');
      this.refreshSkuHint();

      // El apilado inválido no se descarta en silencio: sin esto el guardado
      // vuelve OK y el producto sigue cotizando una caja por unidad.
      if (mode === this.MODE_APILADO && !apilado) {
        this.flow.edit(2, false);
        $('#andreani-edit-apilado-invalid').show();
        $('#andreani-edit-apilado-max-units').trigger('focus');
        return;
      }

      if (mode === this.MODE_MULTIBULTO && this.packageMode() !== 'juego' && this.partialCards().length) {
        this.flow.edit(2, false);
        const $partial = this.partialCards();
        $partial.find('.andreani-bulto-card__incomplete').show();
        $partial.first().find('input[type="number"]').filter(function() { return !(parseFloat($(this).val()) > 0); }).first().trigger('focus');
        $partial.first().find('.andreani-bulto-card__incomplete').get(0).scrollIntoView({ block: 'nearest' });
        return;
      }

      if (mode === this.MODE_MULTIBULTO && this.packageMode() !== 'juego' && !this.hasCompleteBulto()) {
        this.flow.edit(2, false);
        $('#andreani-edit-bultos-invalid').show();
        $('#andreani-bultos-cards .andreani-bulto-card').first().find('input').first().trigger('focus');
        return;
      }

      const discarded = confirmed ? '' : this.discardedConfig();
      if (discarded) {
        const $text = $('#andreani-edit-confirm-discard-text');
        $text.text($text.attr('data-' + discarded));
        const $confirm = $('#andreani-edit-confirm-discard').prop('hidden', false);
        $confirm.get(0).scrollIntoView({ block: 'nearest' });
        return;
      }
      $('#andreani-edit-confirm-discard').prop('hidden', true);

      const $saving = $('#andreani-edit-saving');
      $btn.prop('disabled', true);
      AndreaniLoader.show($saving, { size: 'sm', text: i18n.save_dims_loading });

      $.post(this.config.ajax_url || ajaxurl, $.extend({
        action:     'andreani_save_product_dims',
        nonce:      this.config.nonce_save_dims,
        product_id: $('#andreani-edit-product-id').val(),
      }, this.draftPayload(), { sku: $('#andreani-edit-sku').val() }))
        .done((res) => {
          if (res.success) {
            const $newRow = $('<div>').html(res.data.html).find('.andreani-product-item');
            self.close($newRow);
            AndreaniBoxPreview.mountThumbs($newRow.get(0));
            AndreaniBoxPreview.mountIcons($newRow.get(0));
            AndreaniBoxPreview.mountArt($newRow.get(0));
            AndreaniTestCart.refresh($newRow);
            AndreaniProductsGrid.updateCounts(res.data.counts);
            AndreaniProductsGrid.flash(i18n.editor_saved || 'Producto actualizado.');
            self.open($newRow);
          } else {
            $msg.text((res.data && res.data.message) || i18n.save_dims_error || 'Error.')
              .addClass('andreani-products-inline-msg--error').show();
          }
        })
        .fail((xhr) => {
          const data = self.serverError(xhr);
          if (data.field) self.flow.edit(2, false);
          if (data.field === 'apilado') {
            $('#andreani-edit-apilado-invalid').text(data.message).show();
            $('#andreani-edit-apilado-max-units').trigger('focus');
          } else if (data.field === 'sku') {
            $('#andreani-edit-sku-hint').addClass('andr-pem__hint--error').text(data.message);
            $('#andreani-edit-sku').trigger('focus');
          } else if (data.field === 'bultos') {
            $('#andreani-edit-bultos-invalid').text(data.message).show();
          } else {
            $msg.text(data.message || i18n.save_dims_error || 'Error de red.').addClass('andreani-products-inline-msg--error').show();
          }
        })
        .always(() => {
          $btn.prop('disabled', false);
          AndreaniLoader.hide($saving);
        });
    },

  };

  /* ========================================
   * CARRITO DE PRUEBA (AndreaniTestCart)
   * ======================================== */
  const AndreaniTestCart = {
    config: window.andreani_admin || {},
    $panel: null,
    lines: [],
    timer: null,
    pendingSim: false,
    quotePending: false,
    bigger: false,
    ratesBigger: false,
    simRequest: 0,
    quoteRequest: 0,

    init() {
      this.$panel = $('#andreani-test-cart');
      if (!this.$panel.length) return;
      this.config = window.andreani_admin || {};
      AndreaniBoxPreview.configure($.extend({}, this.config.box_preview, { i18n: (this.config.i18n || {}).dispatch || {} }));
      this.bindEvents();
    },

    t(key) {
      return (this.config.i18n || {})[key] || '';
    },

    bindEvents() {
      const self = this;

      $(document).on('click', '.andreani-cart-add', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const $row = $(this).closest('.andreani-product-item');
        self.add({
          id: parseInt($row.attr('data-product-id'), 10),
          name: $row.attr('data-name'),
          thumb: $row.find('.andreani-product-item__thumb-cell').html()
        });
      });

      $('#andreani-test-cart-toggle').on('click', () => (this.$panel.prop('hidden') ? this.open() : this.close()));
      $('#andreani-test-cart-close').on('click', () => this.close());
      // En window: corre después de modales, pills y pasos, que marcan el Escape que consumen.
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !e.defaultPrevented && !this.$panel.prop('hidden') && !$('.andr-modal:visible').length) this.close();
      });

      this.$panel.on('click', '[data-cart-step]', function () {
        const id = parseInt($(this).attr('data-id'), 10);
        const delta = parseInt($(this).attr('data-cart-step'), 10);
        self.lines = self.lines
          .map((l) => (l.id === id ? Object.assign({}, l, { qty: Math.min(99, l.qty + delta) }) : l))
          .filter((l) => l.qty > 0);
        self.changed();
      });
      this.$panel.on('click', '[data-cart-remove]', function () {
        const id = parseInt($(this).attr('data-cart-remove'), 10);
        self.lines = self.lines.filter((l) => l.id !== id);
        self.changed();
      });

      $('#andreani-test-cart-cp').on('input change', (e) => {
        const cp = e.target.value.trim();
        if (cp === this.cp) return;
        this.cp = cp;
        this.schedule(false);
      });
      $('#andreani-test-cart-cp').on('blur', (e) => {
        const cp = e.target.value.trim();
        if (cp && !this.cpCompleto(cp) && this.lines.length) {
          AndreaniQuote.error($('#andreani-test-cart-rates'), this.t('origen_cp_invalido'));
        }
      });
    },

    open() {
      this.$panel.prop('hidden', false);
      $('.andreani-products-wrap').addClass('has-test-cart');
      $('#andreani-test-cart-toggle').attr('aria-expanded', 'true');
      $('#andreani-test-cart-close').trigger('focus');
      this.schedule(true);
    },

    close() {
      this.$panel.prop('hidden', true);
      $('.andreani-products-wrap').removeClass('has-test-cart');
      $('#andreani-test-cart-toggle').attr('aria-expanded', 'false').trigger('focus');
    },

    add(product) {
      const found = this.lines.find((l) => l.id === product.id);
      if (found) {
        found.qty = Math.min(99, found.qty + 1);
      } else {
        this.lines.push(Object.assign({ qty: 1 }, product));
      }
      this.changed();
    },

    refresh($row) {
      const line = this.lines.find((l) => l.id === parseInt($row.attr('data-product-id'), 10));
      if (line) {
        line.name = $row.attr('data-name');
        line.thumb = $row.find('.andreani-product-item__thumb-cell').html();
        this.changed();
      }
    },

    changed() {
      this.renderLines();
      this.paintRows();
      this.schedule(true);
    },

    paintRows() {
      const total = this.lines.reduce((sum, l) => sum + l.qty, 0);
      $('.andreani-toolbar__sim-count').text(total).prop('hidden', !total);

      $('.andreani-cart-add').each((_, boton) => {
        const id = parseInt($(boton).closest('.andreani-product-item').attr('data-product-id'), 10);
        const line = this.lines.find((l) => l.id === id);
        $(boton).toggleClass('is-in-cart', Boolean(line)).find('.andreani-cart-add__qty').text(line ? line.qty : '+');
      });
    },

    renderLines() {
      const step = (l, delta, label, sign) => '<button type="button" class="andr-btn andr-btn--secondary andr-btn--icon andr-btn--sm" data-id="' + l.id + '" data-cart-step="' + delta + '" aria-label="' + escapeAttr(label) + '">' + sign + '</button>';
      const html = this.lines.map((l) => '<div class="andreani-test-cart__line">'
        + '<span class="andreani-product-item__thumb-cell">' + l.thumb + '</span>'
        + '<span class="andreani-test-cart__name">' + escapeHtml(l.name) + '</span>'
        + '<span class="andreani-test-cart__stepper">'
        + step(l, -1, this.t('sim_remove'), '&minus;') + '<b>' + l.qty + '</b>' + step(l, 1, this.t('sim_add'), '+')
        + '</span>'
        + '<button type="button" class="andreani-icon-btn" data-cart-remove="' + l.id + '" aria-label="' + escapeAttr(this.t('sim_remove_line')) + '" title="' + escapeAttr(this.t('sim_remove_line')) + '">&times;</button>'
        + '</div>').join('');

      $('#andreani-test-cart-lines').html(html);
      AndreaniBoxPreview.mountThumbs($('#andreani-test-cart-lines').get(0));
      $('#andreani-test-cart-empty').prop('hidden', Boolean(this.lines.length));
    },

    // Los contadores suben ya: una respuesta pedida antes del cambio no puede pintarse encima.
    schedule(rearmar) {
      clearTimeout(this.timer);
      this.quoteRequest += 1;
      $('#andreani-test-cart-rates').attr('aria-busy', 'true').addClass('andr-stale');
      if (rearmar) {
        this.simRequest += 1;
        $('#andreani-test-cart-result, #andreani-test-cart-stage').addClass('andr-stale').attr('aria-busy', 'true');
      }
      this.pendingSim = this.pendingSim || rearmar;
      this.timer = setTimeout(() => {
        if (this.$panel.prop('hidden')) return;
        if (this.pendingSim) this.simulate();
        this.pendingSim = false;
        this.quote();
      }, 350);
    },

    siluetas($results) {
      $results.removeClass('andr-stale').attr('aria-busy', 'true').html(
        '<span class="screen-reader-text" role="status">' + escapeHtml(this.t('quote_loading')) + '</span>'
        + '<span class="andr-skeleton" aria-hidden="true"></span>'.repeat(this.bigger ? 1 : 2)
      );
    },

    cpCompleto(cp) {
      return /^(\d{4}|[A-Za-z]\d{4}[A-Za-z]{3})$/.test(cp);
    },

    payloadLines() {
      return this.lines.map((l) => ({ product_id: l.id, quantity: l.qty }));
    },

    simulate() {
      const self = this;
      const paint = (packages, mixed, force, forceReason, forceNote, storeBox, verdict) => AndreaniBoxPreview.paint({
        verdict: verdict,
        advice: true,
        storeBox: storeBox || null,
        svg: document.getElementById('andreani-test-cart-stage'),
        result: document.getElementById('andreani-test-cart-result'),
        packages: packages,
        cart: true,
        list: true,
        mixed: mixed,
        forceBigger: force,
        forceReason: forceReason,
        forceNote: forceNote,
        emptyText: self.t('sim_empty_preview'),
      });
      const id = this.simRequest;
      const $skipped = $('#andreani-test-cart-skipped');
      const listo = () => $('#andreani-test-cart-result, #andreani-test-cart-stage').removeClass('andr-stale').removeAttr('aria-busy');

      if (!this.lines.length) {
        $skipped.prop('hidden', true);
        paint([], false);
        listo();
        return;
      }

      const fallo = () => {
        if (id !== self.simRequest) return;
        listo();
        paint([], false);
        $skipped.text(self.t('network_error')).prop('hidden', false);
      };

      $.post(this.config.ajax_url || ajaxurl, {
        action: 'andreani_simulate_cart',
        nonce:  this.config.nonce_simulate_cart,
        lines:  this.payloadLines(),
      }).done((res) => {
        if (id !== self.simRequest) return;
        listo();
        if (!res.success) {
          fallo();
          return;
        }
        const packages = res.data.packages || [];
        const names = self.lines.filter((l) => (res.data.skipped || []).indexOf(l.id) !== -1).map((l) => l.name);
        const strings = (self.config.i18n || {}).dispatch || {};
        const forcing = res.data.force_bigger ? self.lines.find((l) => l.id === parseInt(res.data.force_line, 10)) : null;
        let forceNote = forcing ? AndreaniBoxPreview.fill(res.data.force_reason === 'multibulto' ? strings.cart_forced_multi : strings.cart_forced_separate, forcing.name) : '';
        if (forceNote && res.data.force_bundle) forceNote += ' ' + strings.cart_rest_together;
        const bigger = paint(packages, new Set(packages.map((p) => p.product_id)).size > 1, !!res.data.force_bigger, res.data.force_reason, forceNote, res.data.store_box, res.data.verdict);
        if (!bigger && forceNote) {
          document.getElementById('andreani-test-cart-result').insertAdjacentHTML('beforeend', '<span class="andr-dispatch__note">' + escapeHtml(forceNote) + '</span>');
        }
        $skipped.text(names.length ? self.t('sim_skipped') + ' ' + names.join(', ') : '').prop('hidden', !names.length);
        self.bigger = bigger;
        // Las tarifas viejas de otro servicio no sirven ni atenuadas.
        if (self.quotePending && self.ratesBigger !== bigger) self.siluetas($('#andreani-test-cart-rates'));
      }).fail(fallo);
    },

    quote() {
      const $results = $('#andreani-test-cart-rates');
      const cp = String($('#andreani-test-cart-cp').val() || '').trim();
      const id = this.quoteRequest;

      if (!this.lines.length || !this.cpCompleto(cp)) {
        $results.prop('hidden', true).removeAttr('aria-busy').removeClass('andr-stale').empty();
        return;
      }

      if (!$results.find('.andr-rate').length) this.siluetas($results);
      $results.prop('hidden', false);
      this.quotePending = true;

      const mostrar = (res, xhr) => {
        this.quotePending = false;
        this.ratesBigger = this.bigger;
        AndreaniQuote.show($results, res, xhr);
      };

      $.post(this.config.ajax_url || ajaxurl, {
        action:     'andreani_test_quote',
        nonce:      this.config.nonce_test_quote,
        cp_destino: cp,
        lines:      this.payloadLines(),
      })
        .done((res) => { if (id === this.quoteRequest) mostrar(res); })
        .fail((xhr) => { if (id === this.quoteRequest) mostrar(null, xhr); });
    },
  };

  /* ========================================
   * INITIALIZATION
   * ======================================== */
  $(function() {
    AndreaniAdmin.init();
    AndreaniShipments.init();
    AndreaniPrintSettings.init();
    AndreaniInfoBox.init();
    AndreaniTabs.init();
    AndreaniGrid.init();
    // Después de AndreaniGrid: primero la fecha de la URL tiene que estar en los inputs.
    AndreaniTableLoader.init();
    AndreaniFilters.init();
    AndreaniBulkBar.init();
    AndreaniRowExpander.init();
    AndreaniOrderPacking.init();
    AndreaniProductsGrid.init();
    AndreaniProductEdit.init();
    AndreaniTestCart.init();
  });

  window.AndreaniAdmin = AndreaniAdmin;
  window.AndreaniShipments = AndreaniShipments;
  window.AndreaniPrintSettings = AndreaniPrintSettings;
  window.AndreaniTableLoader = AndreaniTableLoader;
  window.AndreaniInfoBox = AndreaniInfoBox;
  window.AndreaniTabs = AndreaniTabs;
  window.AndreaniGrid = AndreaniGrid;
  window.AndreaniFilters = AndreaniFilters;
  window.AndreaniBulkBar = AndreaniBulkBar;
  window.AndreaniRowExpander = AndreaniRowExpander;
  window.AndreaniProductsGrid = AndreaniProductsGrid;
  window.AndreaniProductEdit = AndreaniProductEdit;
  const AndreaniQuoteCp = {
    key: 'andreani_quote_cp',

    init() {
      const $input = $('#andreani-test-cart-cp');
      try {
        if (!$input.val()) $input.val(window.sessionStorage.getItem(this.key) || '');
        $input.on('input change', () => window.sessionStorage.setItem(this.key, $input.val().trim()));
      } catch (e) {
        return;
      }
    },
  };

  window.AndreaniTestCart = AndreaniTestCart;
  window.AndreaniQuoteCp = AndreaniQuoteCp;

  $(function () {
    AndreaniQuoteCp.init();
  });
})(jQuery);
