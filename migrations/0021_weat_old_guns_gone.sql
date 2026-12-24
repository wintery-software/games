-- Four of the old guns, and the rounds only one of them fired, taken out of the game: their prices go with them, and what shops have of them to sell.
DELETE FROM weat_economy WHERE replace(item, 'sells/', '') IN ('mosin', 'kar98k', 'sks', 'm1911', 'mauserRounds');
