<?php
/**
 * Partial: panel del carrito de prueba.
 *
 * @package AndreaniPlugin
 */

defined( 'ABSPATH' ) || exit;
?>
<aside id="andreani-test-cart" class="andreani-test-cart" aria-labelledby="andreani-test-cart-title" hidden>
	<header class="andreani-test-cart__header">
		<h2 id="andreani-test-cart-title" class="andreani-test-cart__title"><?php esc_html_e( 'Carrito de prueba', 'andreani-shipping' ); ?></h2>
		<button type="button" class="andreani-icon-btn andreani-icon-btn--bordered" id="andreani-test-cart-close" aria-label="<?php esc_attr_e( 'Cerrar', 'andreani-shipping' ); ?>">&times;</button>
	</header>
	<div class="andreani-test-cart__body">
		<div id="andreani-test-cart-lines"></div>
		<p id="andreani-test-cart-empty" class="andr-dispatch__message"><?php esc_html_e( 'Sumá productos desde la lista.', 'andreani-shipping' ); ?></p>

		<div class="andr-dispatch__stage"><svg id="andreani-test-cart-stage" role="img" aria-label="<?php esc_attr_e( 'Vista previa del pedido', 'andreani-shipping' ); ?>"></svg></div>
		<div id="andreani-test-cart-result" class="andr-dispatch__result andr-dispatch__result--empty" aria-live="polite"></div>
		<p id="andreani-test-cart-skipped" class="andr-dispatch__message" hidden></p>

		<label class="andreani-quote-tester__field">
			<span class="andreani-quote-tester__label"><?php esc_html_e( 'CP destino', 'andreani-shipping' ); ?></span>
			<input type="text" id="andreani-test-cart-cp" maxlength="8" placeholder="<?php esc_attr_e( 'Ej: 1425', 'andreani-shipping' ); ?>" />
		</label>
		<div id="andreani-test-cart-rates" class="andreani-quote-results" aria-live="polite" hidden></div>
	</div>
</aside>
