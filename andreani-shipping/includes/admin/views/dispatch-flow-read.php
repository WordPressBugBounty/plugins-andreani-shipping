<?php
/**
 * Modo lectura de "cómo viaja".
 *
 * @package AndreaniPlugin
 * @var array  $strings       Textos de Andreani_Product_Bultos::get_ui_strings().
 * @var string $flow_edit_url Link a la edición en WooCommerce, o null si ya se está ahí.
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="andreani-flow__read">
	<div class="andreani-flow__text" data-flow-text aria-live="polite"></div>
	<div class="andreani-flow__actions">
		<button type="button" class="andr-btn andr-btn--secondary andr-btn--sm" data-flow-change><?php echo esc_html( $strings['flow_change'] ); ?></button>
		<?php if ( null !== $flow_edit_url ) : ?>
			<a class="andr-pem__product-link" id="andreani-edit-product-link" href="<?php echo esc_url( $flow_edit_url ); ?>" target="_blank" rel="noopener" hidden><?php esc_html_e( 'Editar en WooCommerce', 'andreani-shipping' ); ?> &#8599;</a>
		<?php endif; ?>
	</div>
</div>
<p class="andr-dispatch__warnbox" data-andr="no-bigger" hidden><?php echo esc_html( $strings['no_bigger'] ); ?></p>
