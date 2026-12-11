const SectionDivider = ({ id, icon, title, subtitle }) => {
  return (
    <div id={id} className="section-divider section-anchor">
      <div className="section-divider-content">
        {icon && <span className="section-divider-icon">{icon}</span>}
        <h3 className="section-divider-title">{title}</h3>
      </div>
      {subtitle && (
        <span className="section-divider-subtitle">{subtitle}</span>
      )}
    </div>
  );
};

export default SectionDivider;
