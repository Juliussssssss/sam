import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';

export function MinAge(
  minAge: number,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'minAge',
      target: object.constructor,
      propertyName: propertyName,
      constraints: [minAge],
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const [minAge] = args.constraints;

          if (!(value instanceof Date)) {
            return false;
          }

          const today = new Date();
          let age = today.getFullYear() - value.getFullYear();
          const monthDiff = today.getMonth() - value.getMonth();
          const dayDiff = today.getDate() - value.getDate();

          // Adjust age if birthday hasn't occurred yet this year
          if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
            age--;
          }

          return age >= minAge;
        },
        defaultMessage(args: ValidationArguments) {
          const [minAge] = args.constraints;
          return `You must be at least ${minAge} years old`;
        },
      },
    });
  };
}
