<?php
/**
 * Pill de filtro con su panel, compartida por las grillas del plugin.
 *
 * @package AndreaniPlugin
 * @var string $andreani_pill_key     Identificador de la pill.
 * @var string $andreani_pill_title   Texto del botón.
 * @var string $andreani_pill_body    Vista con un cuerpo propio, o '' para usar las opciones.
 * @var array  $andreani_pill_options Filas: group, value, label, node (ícono) y, opcionales, help, count, separated, tone y step.
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="andreani-pill" data-pill="<?php echo esc_attr( $andreani_pill_key ); ?>">
	<button type="button" class="andreani-filter-trigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="andreani-pill-<?php echo esc_attr( $andreani_pill_key ); ?>">
		<span class="andreani-filter-trigger__label"><?php echo esc_html( $andreani_pill_title ); ?></span>
		<span class="andreani-filter-trigger__count" hidden>0</span>
	</button>
	<div id="andreani-pill-<?php echo esc_attr( $andreani_pill_key ); ?>" class="andreani-filters-popover" role="dialog" aria-label="<?php echo esc_attr( $andreani_pill_title ); ?>" hidden>
		<div class="andreani-filters-popover__body">
			<?php if ( '' !== $andreani_pill_body ) : ?>
				<?php require $andreani_pill_body; ?>
			<?php else : ?>
				<?php foreach ( $andreani_pill_options as $andreani_option ) : ?>
					<label class="andreani-filter-option<?php echo empty( $andreani_option['separated'] ) ? '' : ' andreani-filter-option--separated'; ?><?php echo empty( $andreani_option['step'] ) ? '' : ' andreani-filter-option--step'; ?>">
						<input type="checkbox" value="<?php echo esc_attr( $andreani_option['value'] ); ?>" data-filter-check="<?php echo esc_attr( $andreani_option['group'] ); ?>" data-label="<?php echo esc_attr( $andreani_option['label'] ); ?>" />
						<span class="andreani-filter-option__node <?php echo esc_attr( isset( $andreani_option['tone'] ) ? $andreani_option['tone'] : '' ); ?>"><?php echo $andreani_option['node']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- SVG interno o service_icon(), que ya escapa. ?></span>
						<span class="andreani-filter-option__text">
							<span class="andreani-filter-option__name"><?php echo esc_html( $andreani_option['label'] ); ?></span>
							<?php if ( ! empty( $andreani_option['help'] ) ) : ?>
								<span class="andreani-filter-option__help"><?php echo esc_html( $andreani_option['help'] ); ?></span>
							<?php endif; ?>
						</span>
						<?php if ( isset( $andreani_option['count'] ) ) : ?>
							<span class="andreani-filter-option__count" data-count="<?php echo esc_attr( $andreani_option['value'] ); ?>"><?php echo esc_html( number_format_i18n( $andreani_option['count'] ) ); ?></span>
						<?php endif; ?>
					</label>
				<?php endforeach; ?>
			<?php endif; ?>
		</div>
		<footer class="andreani-filters-popover__footer">
			<button type="button" class="andr-btn andr-btn--ghost andr-btn--sm" data-pill-clear disabled><?php esc_html_e( 'Limpiar', 'andreani-shipping' ); ?></button>
			<button type="button" class="andr-btn andr-btn--primary andr-btn--sm" data-pill-done><?php esc_html_e( 'Listo', 'andreani-shipping' ); ?></button>
		</footer>
	</div>
</div>
