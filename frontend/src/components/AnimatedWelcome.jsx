import React from 'react';
import './AnimatedWelcome.css';

const Letters = ({ text, offset = 0 }) =>
  Array.from(text).map((char, i) => (
    <span key={i} aria-hidden="true" className="welcome-glass__ch" style={{ '--i': offset + i }}>
      {char}
    </span>
  ));

// "Bienvenue, Prénom Nom" dans une pastille de verre :
// la vitre se dévoile, les lettres sortent du flou une à une, puis un reflet et une vague de lumière repassent en boucle
export const AnimatedWelcome = ({ name }) => {
  const hello = 'Bienvenue,';
  const who = String(name || '').trim();
  return (
    <span className="welcome-glass" aria-label={`${hello} ${who}`.trim()}>
      <span className="welcome-glass__text">
        <span className="welcome-hi">
          <Letters text={`${hello} `} />
        </span>
        <span className="welcome-name">
          <Letters text={who} offset={hello.length + 1} />
        </span>
      </span>
    </span>
  );
};
