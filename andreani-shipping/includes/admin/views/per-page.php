<?php
/**
 * Selector "Por página" de las grillas del plugin.
 *
 * @package AndreaniPlugin
 * @var int[] $per_page_options Cantidades ofrecidas.
 * @var int   $current_per_page Cantidad elegida.
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="andreani-per-page" role="group" aria-label="<?php esc_attr_e( 'Cantidad por página', 'andreani-shipping' ); ?>">
	<span class="andreani-per-page__label"><?php esc_html_e( 'Por página', 'andreani-shipping' ); ?></span>
	<?php foreach ( $per_page_options as $opt ) : ?>
		<button
			type="button"
			class="andreani-per-page__btn<?php echo $current_per_page === $opt ? ' is-active' : ''; ?>"
			data-per-page="<?php echo esc_attr( $opt ); ?>"
			aria-pressed="<?php echo $current_per_page === $opt ? 'true' : 'false'; ?>"
		><?php echo esc_html( $opt ); ?></button>
	<?php endforeach; ?>
</div>
