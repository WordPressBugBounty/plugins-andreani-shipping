<?php
/**
 * Filtros aplicados y "Limpiar todo".
 *
 * @package AndreaniPlugin
 * @var string $andreani_applied_id Id del contenedor.
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="andreani-active-pills" id="<?php echo esc_attr( $andreani_applied_id ); ?>">
	<div class="andreani-active-pills__list" id="<?php echo esc_attr( $andreani_applied_id ); ?>-list"></div>
	<button type="button" class="andreani-active-pills__clear" id="<?php echo esc_attr( $andreani_applied_id ); ?>-clear">
		<?php esc_html_e( 'Limpiar todo', 'andreani-shipping' ); ?>
	</button>
</div>
